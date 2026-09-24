import { Elysia, t } from 'elysia';
import { cors } from '@elysiajs/cors';
import { saveRecordingMetadata, getSessionRecording } from './controllers';
import { EgressClient, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { S3Client, CreateMultipartUploadCommand, UploadPartCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { db } from '../../shared/db';
import { classes, classRecordings, recordingIncidents, timetables } from '../../shared/schema';
import { eq, and, count, isNull } from 'drizzle-orm';
import { workerData } from 'worker_threads';
import { redis, invalidateCachePattern } from '../../shared/redis';
import { verifyToken } from '../../shared/authMiddleware';

// VERSION: 3.0 - Per-track egress (zero transcode) + Redis priority queue + graceful exit + incident logging
const port = workerData?.port || process.env.PORT || 3005;

if (!process.env.DATABASE_URL) throw new Error('Startup error: DATABASE_URL is missing.');
if (!process.env.SUPABASE_JWT_SECRET) throw new Error('Startup error: SUPABASE_JWT_SECRET is missing.');

const livekitUrl = process.env.LIVEKIT_URL || '';
const livekitApiKey = process.env.LIVEKIT_API_KEY || '';
const livekitApiSecret = process.env.LIVEKIT_API_SECRET || '';

// Gate for routes that are only ever called service-to-service (by
// chat-webhook-service's LiveKit webhook handler or scheduling-service's
// moderation endpoints via shared/liveKitServiceClient.ts) and were never
// meant to be reachable by a browser - reuses LIVEKIT_API_SECRET as a shared
// secret (every caller already has it; no new Render env var to provision)
// rather than trusting Nginx's routing table alone to keep them hidden.
function assertInternalCaller(headers: any): { ok: true } | { ok: false; status: number; error: string } {
  const provided = headers['x-internal-secret'];
  if (!livekitApiSecret || !provided || provided !== livekitApiSecret) {
    return { ok: false, status: 401, error: 'Unauthorized: internal service call required.' };
  }
  return { ok: true };
}

const s3Bucket = process.env.S3_BUCKET || '';
// When pointed at Supabase Storage's S3-compatible endpoint (forcePathStyle
// true), this must be "us-east-1" regardless of the Supabase project's real
// region ("ap-southeast-1") - LiveKit's Go egress worker's AWS SDK rejects
// the real region during SigV4 auth-scheme binding when paired with a custom
// (non-AWS) endpoint + forcePathStyle, failing every upload with "bind auth
// scheme params: invalid input region". forcePathStyle bypasses region-based
// URL construction entirely, so the region value only affects signing there
// - us-east-1 works universally. Confirmed empirically 2026-07-05. For a real
// AWS bucket (S3_FORCE_PATH_STYLE=false), use the bucket's actual region.
const s3Region = process.env.S3_REGION || '';
const s3Endpoint = process.env.S3_ENDPOINT || '';
// Use S3_PUBLIC_ENDPOINT for database entries (e.g. your Render Gateway URL)
// This avoids CORS issues by routing fetch requests through your own domain.
const s3PublicEndpoint = process.env.S3_PUBLIC_ENDPOINT || s3Endpoint;

const isLocalS3 = s3Endpoint.includes('localhost') || s3Endpoint.includes('127.0.0.1') || s3Endpoint.includes('ngrok-free.dev') || s3Endpoint.includes('ngrok');
const s3AccessKey = isLocalS3 ? 'anonymous' : (process.env.AWS_ACCESS_KEY_ID || '');
const s3Secret = isLocalS3 ? 'anonymous' : (process.env.AWS_SECRET_ACCESS_KEY || '');
// Path-style (endpoint/bucket/key) is what Supabase Storage's S3-compatible
// endpoint and local LocalStack both require - real AWS S3 buckets created
// after ~2020 don't reliably support it, so a real-AWS S3_ENDPOINT needs this
// set to "false" to get virtual-hosted style (bucket.s3.region.amazonaws.com/key)
// instead. Defaults to true so Supabase/local dev behavior is unchanged unless
// explicitly opted out. Read once here, used both for the actual egress upload
// (forcePathStyle below) and for building the DB-stored public URL to match.
const s3ForcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? 'true') !== 'false';
function buildS3PublicUrl(filepath: string): string {
  return s3ForcePathStyle ? `${s3PublicEndpoint}/${s3Bucket}/${filepath}` : `${s3PublicEndpoint}/${filepath}`;
}

// ── Client-side recording: S3 multipart upload endpoints ──────────────────────
// Reuses the exact same bucket/region/endpoint/credentials as the LiveKit
// egress path above (S3Upload just above uses these same values) so a
// client-mode class's files land in the identical bucket/key convention a
// livekit-mode class would use - signRecordingUrl (services/shared/storageUrl.ts)
// then signs reads for both identically, with no branching needed there.
const clientRecordingS3 = new S3Client({
  region: s3Region,
  endpoint: s3Endpoint || undefined,
  forcePathStyle: s3ForcePathStyle,
  credentials: { accessKeyId: s3AccessKey, secretAccessKey: s3Secret },
});
// @aws-sdk/s3-request-presigner ships its own nested @smithy/types that
// structurally conflicts with the root one purely at the type level
// (duplicate-version artifact, not a real API mismatch - this exact call
// shape already works fine at runtime, same as storageUrl.ts's identical
// getSignedUrl(s3Client, ...) usage elsewhere). Cast once here instead of at
// every call site.
const presignS3: (client: any, command: any, opts: { expiresIn: number }) => Promise<string> = getSignedUrl as any;

// Real-user bearer-token gate (not the internal-secret pattern the webhook-only
// routes use) - these are called directly by the teacher's own browser, same
// shape as saveRecordingMetadata's ownership check in controllers.ts.
async function assertTeacherOwnsClass(headers: any, classId: string): Promise<
  { ok: true } | { ok: false; status: number; error: string }
> {
  let caller;
  try {
    caller = await verifyToken(headers['authorization']);
  } catch (err: any) {
    return { ok: false, status: 401, error: err.message || 'Unauthorized.' };
  }
  if (caller.roles.includes('ADMIN')) return { ok: true };
  const rows = await db.select({ teacherId: classes.teacherId }).from(classes).where(eq(classes.id, classId)).limit(1);
  if (rows.length === 0) return { ok: false, status: 404, error: 'Class not found.' };
  if (rows[0].teacherId !== caller.id) return { ok: false, status: 403, error: 'Forbidden: not your class.' };
  return { ok: true };
}

// How many egress slots are available simultaneously - empirically measured against
// this project's actual LiveKit Cloud account (not assumed from generic Build-plan
// docs, which say 2): 4 concurrent RoomCompositeEgress starts all succeeded, 8
// concurrent got exactly 4 accepted + 4 rejected with "concurrent egress sessions
// limit exceeded" (see qa-findings.md). Re-verify if the plan ever changes.
const EGRESS_LIMIT = Number(process.env.LIVEKIT_EGRESS_LIMIT ?? 4);
// Server-side twin of clientRecorder.ts's MIN_SEGMENT_MS (frontends/host/src/
// lib/clientRecorder.ts) -- see that constant's comment for the full
// reasoning (a segment this short reliably uploads a real-but-undecodable
// webm). Kept in sync manually since the two live in separate deployables.
const MIN_CLIENT_SEGMENT_MS = 4_000;
// A per-room cap distinct from this was tried and reverted the same day: live
// classroom tests seemed to show a stricter per-room ceiling (~2), but that
// evidence was weak (a synthetic single-room test got 3/4 through, and earlier
// classroom tracks that got rejected DID eventually succeed given enough retries)
// - and enforcing an unverified per-room number ourselves is strictly worse than
// not enforcing one: it PRE-BLOCKS an attempt that LiveKit's real API might have
// actually accepted, with zero chance to ever retry-succeed, instead of just
// trying and letting a real rejection (which we already catch and retry with
// backoff) be the source of truth. Removed; rely on the account-wide limit above
// plus the existing "concurrent limit hit -> re-queue" retry path.
// How long to wait before force-deleting a room after the teacher ends class (ms).
// Also gates how long a class stays non-COMPLETED on the schedule after the
// teacher's connection just drops (see chat-webhook-service webhook.ts's
// room_finished handler, which only fires once this deletion actually runs) -
// was 60s/2min-capped, so a teacher's brief disconnect (network blip, tab
// reload) made their own class vanish off the schedule as "completed" well
// before they had a real chance to rejoin via /api/cancel-room-deletion.
const ROOM_DELETE_DELAY_MS = Number(process.env.ROOM_DELETE_DELAY_MS ?? 600000);

// Shared by the explicit /api/broadcast-class-ending route (teacher End Class /
// admin Terminate - fires immediately, real end) and schedule-room-deletion's
// timer (teacher merely disconnected - fires only once the grace period actually
// elapses without the teacher rejoining, right before the room is torn down, so
// students never see a "class ending" prompt for a teacher who's still coming back).
async function broadcastClassEnding(room: string, delayMs?: number, reason?: string) {
  const countdown = Math.min(Number(delayMs ?? ROOM_DELETE_DELAY_MS), 600000);
  await redis.publish(`classroom:chat:${room}`, JSON.stringify({
    event: 'class_ending',
    room,
    countdown,
    reason: reason || undefined,
    timestamp: Date.now(),
  }));
  console.log(`[Recording] Broadcast class_ending to room ${room} (countdown=${countdown}ms, reason=${reason || 'default'})`);
}

const livekitHost = livekitUrl.replace('wss://', 'https://').replace('ws://', 'http://');
const egressClient = new EgressClient(livekitHost, livekitApiKey, livekitApiSecret);
const roomService = new RoomServiceClient(livekitHost, livekitApiKey, livekitApiSecret);

// ── Redis Key Helpers (uses the shared ioredis client - same connection/pub-sub
// channel convention as chat-webhook-service's ws-controllers.ts) ─────────────────
const QUEUE_KEY = 'recording:queue'; // Sorted set: score=priority, member=JSON job
const SLOTS_KEY = 'recording:slots'; // Integer counter of active egress sessions
// Pending `roomService.deleteRoom()` timers scheduled by /api/schedule-room-deletion,
// keyed by room (classId). A teacher's `participant_left` schedules one of these on
// ANY disconnect - including a page refresh, a brief network drop, or the app being
// backgrounded, not just a deliberate "Leave"/"End Class" - because that's the only
// way to reliably prompt students to exit when a teacher's tab just vanishes. Without
// tracking the handle here, a teacher who reconnects well within the delay window
// (the common case for a refresh) looks fine to them, but the room still gets force-
// deleted out from under everyone once the original timer fires - silently ending an
// actively-running class and permanently marking it COMPLETED for all roles. See
// cancelScheduledRoomDeletion, called from chat-webhook-service on the teacher's next
// participant_joined for this room.
const roomDeletionTimers = new Map<string, ReturnType<typeof setTimeout>>();

function cancelScheduledRoomDeletion(room: string): boolean {
  const existing = roomDeletionTimers.get(room);
  if (!existing) return false;
  clearTimeout(existing);
  roomDeletionTimers.delete(room);
  return true;
}
const activeEgressKey = (egressId: string) => `recording:active:${egressId}`;
// Set once a teacher has explicitly STARTED recording for a class (via
// /api/start-recording). Recording is opt-in per session: `recordingEnabled`
// on the class only means the teacher is *allowed* to record, not that every
// track is auto-captured. The webhook-driven per-track path checks this flag
// so late-publishing tracks (camera after mic, a mid-class joiner) still get
// captured once recording is on - but nothing records until the teacher hits
// Record. TTL is a safety net (one class == one room, so it never needs to
// outlive the session).
const roomRecordingActiveKey = (room: string) => `recording:room-active:${room}`;
const ROOM_RECORDING_ACTIVE_TTL_SEC = 60 * 60 * 8;
const queuedFlagKey = (room: string, trackSid: string) => `recording:queued:${room}:${trackSid}`;
const pendingTracksKey = (room: string, identity: string) => `recording:pending:${room}:${identity}`;
const roomGraceKey = (room: string) => `recording:grace:${room}`;
const roomGraceStartKey = (room: string) => `recording:gracestart:${room}`;
const activeCountKey = (room: string, identity: string) => `recording:activecount:${room}:${identity}`;

// A room's initial burst of tracks (camera/mic/screen, published moments apart as
// each device initializes) needs to all land in the queue before any of them can
// claim a slot - otherwise mic (which initializes faster than camera in every
// browser) reliably wins both concurrent egress slots despite camera having the
// higher PRIORITY value. roomGraceKey is refreshed (not just set once) on every
// enqueue in the room, so the gate holds through the whole burst instead of a
// single fixed window from the first track - live testing showed camera can take
// anywhere from ~2s to ~6s longer than mic to enqueue, well past a fixed 2s
// window. roomGraceStartKey caps the total wait so a room that will never publish
// a camera (audio-only participant) doesn't gate indefinitely.
const ENQUEUE_GRACE_MS = 4000;
const MAX_ENQUEUE_GRACE_MS = 10000;

// ── Priority Levels (lower number = higher priority, processed first) ─────────────
// Interleaved across participants, not grouped by person: with EGRESS_LIMIT=2 and a
// teacher+student both needing camera+mic, grouping (teacher_camera=1,
// teacher_microphone=2, ...) meant the teacher's two tracks alone already filled
// every slot - the student's tracks then never got a turn for the entire class
// (confirmed live: queued the whole session, never once processed). Interleaving so
// both people's cameras rank ahead of either person's microphone means the 2
// scarcest slots go to one video track per person instead of both tracks of one
// person - no participant is fully locked out for the whole class.
const PRIORITY = {
  teacher_camera: 1,
  student_camera: 2,
  teacher_microphone: 3,
  student_microphone: 4,
  teacher_screen: 5,
  student_screen: 6,
  screen_audio: 7,
  unknown: 8,
} as const;

function getJobPriority(identity: string, trackType: string): number {
  const isTeacher = identity.endsWith('-teacher');
  if (trackType === 'camera') return isTeacher ? PRIORITY.teacher_camera : PRIORITY.student_camera;
  if (trackType === 'microphone') return isTeacher ? PRIORITY.teacher_microphone : PRIORITY.student_microphone;
  if (trackType === 'screen') return isTeacher ? PRIORITY.teacher_screen : PRIORITY.student_screen;
  if (trackType === 'screen_audio') return PRIORITY.screen_audio;
  return PRIORITY.unknown;
}

// ── Track Source Normalization ────────────────────────────────────────────────────
type NormalizedTrackSource = 'camera' | 'microphone' | 'screen' | 'screen_audio' | 'unknown';

function normalizeTrackSource(source: unknown, name?: string): NormalizedTrackSource {
  if (source === 1) return 'camera';
  if (source === 2) return 'microphone';
  if (source === 3) return 'screen';
  if (source === 4) return 'screen_audio';

  const value = String(source ?? '').toLowerCase();
  if (value === 'camera' || value === 'track_source_camera') return 'camera';
  if (value === 'microphone' || value === 'track_source_microphone') return 'microphone';
  if (value === 'screen_share' || value === 'screenshare' || value === 'track_source_screen_share') return 'screen';
  if (value === 'screen_share_audio' || value === 'track_source_screen_share_audio') return 'screen_audio';

  const trackName = name?.toLowerCase() ?? '';
  if (trackName.includes('screen')) return 'screen';
  if (trackName.includes('camera')) return 'camera';
  if (trackName.includes('microphone') || trackName.includes('mic')) return 'microphone';

  return 'unknown';
}

function isQuotaExceeded(error: unknown) {
  return String((error as any)?.message ?? error).toLowerCase().includes('egress minutes exceeded');
}

async function waitForTrackToBeVisible(room: string, identity: string, trackSid: string, timeoutMs: number) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const p = await roomService.getParticipant(room, identity);
      const t = p.tracks.find(x => x.sid === trackSid);
      // Some LiveKit event sequences fire before the track is fully active/subscribable.
      // Waiting a short period prevents "black" egress files for screen share.
      if (t && !t.muted) return true;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  return false;
}

// ── Egress Queue Job Type ───────────────────────────────────────────────────────
interface EgressJob {
  room: string;
  trackSid: string;
  identity: string;
  trackType: string;
  priority: number;
  enqueuedAt: number;
}

// ── Enqueue a track recording job into Redis ────────────────────────────────────
async function enqueueTrackRecording(job: EgressJob): Promise<{ queued: boolean; reason?: string }> {
  const flagKey = queuedFlagKey(job.room, job.trackSid);

  // Dedup: if already queued or active, skip
  const alreadyQueued = await redis.exists(flagKey);
  if (alreadyQueued) return { queued: false, reason: 'already_queued' };

  const jobJson = JSON.stringify(job);
  await redis.zadd(QUEUE_KEY, job.priority, jobJson);
  // This flag now stays set for the track's entire active-recording duration (not
  // just while briefly queued - see the comment in startTrackEgressFromJob), so a
  // 1h TTL was too short for classes that run close to or past that; 6h as a
  // generous safety net against orphaned keys, not an expected real duration.
  await redis.set(flagKey, '1', 'EX', 21600);

  // Refreshed on every enqueue (not NX) so the gate holds through the whole burst,
  // not just a fixed window from the first track - see comment at the const decl.
  await redis.set(roomGraceKey(job.room), '1', 'PX', ENQUEUE_GRACE_MS);
  // Marks when the burst started, once, so processQueue can cap the total wait.
  await redis.set(roomGraceStartKey(job.room), Date.now().toString(), 'PX', MAX_ENQUEUE_GRACE_MS, 'NX');

  // Track how many pending tracks this participant has (for exit confirmation).
  // TTL so this counter key doesn't accumulate forever in Redis once it settles
  // at 0 (there's no natural point where we DEL it, since a participant can
  // re-enqueue more tracks later in the same class).
  await redis.incr(pendingTracksKey(job.room, job.identity));
  await redis.expire(pendingTracksKey(job.room, job.identity), 3600);

  console.log(`[Recording Queue] Enqueued ${job.trackType} for ${job.identity} (priority=${job.priority}, room=${job.room})`);
  return { queued: true };
}

// ── The core queue processor - runs every 500ms ─────────────────────────────────
let processorRunning = false;

async function processQueue() {
  if (processorRunning) return;
  processorRunning = true;
  try {
    const slotsStr = await redis.get(SLOTS_KEY);
    const currentSlots = parseInt(slotsStr ?? '0', 10);
    if (currentSlots >= EGRESS_LIMIT) return;

    const openSlots = EGRESS_LIMIT - currentSlots;
    // Lives OUTSIDE the loop and is only ever populated from Redis once per key
    // (never overwritten) - a claim within one iteration increments the in-memory
    // count immediately so the NEXT iteration of this same tick sees it, even
    // though the real Redis counter won't update until the fire-and-forget
    // startTrackEgressFromJob call actually resolves. Declaring this fresh inside
    // the loop (a bug found and fixed the same day) meant a single tick with
    // several open slots could claim more than the fairness cap allows for the
    // same identity, since each iteration re-read stale (pre-claim) Redis values.
    const activeCounts = new Map<string, number>();
    for (let i = 0; i < openSlots; i++) {
      // Look at candidates in priority order (ascending score = highest priority
      // first) rather than blindly popping the single best one - a candidate whose
      // room is still within its ENQUEUE_GRACE_MS window gets skipped in favor of
      // the next one, so a room that just started can't have a slot claimed by a
      // lower-priority track (mic) before a higher-priority sibling (camera) has
      // even finished enqueueing.
      const candidates = await redis.zrange(QUEUE_KEY, 0, 49, 'WITHSCORES');
      if (!candidates || candidates.length === 0) break;

      const parsedCandidates: EgressJob[] = [];
      for (let c = 0; c < candidates.length; c += 2) {
        try { parsedCandidates.push(JSON.parse(candidates[c])); } catch {}
      }

      // Per-participant fairness cap: don't let one identity claim a 2nd slot in
      // this room while another identity here has zero active slots and something
      // queued - otherwise, whoever happens to join/publish first (always the
      // teacher, since they must start the session) claims every slot before the
      // other person even connects, and the ENQUEUE_GRACE_MS window (which only
      // covers near-simultaneous publishes) can't help since there's nothing to
      // race against yet at that point. Only matters once every identity present
      // has gotten at least one slot - after that, ordinary priority applies.
      for (const job of parsedCandidates) {
        const mapKey = `${job.room}:${job.identity}`;
        if (activeCounts.has(mapKey)) continue;
        const count = parseInt((await redis.get(activeCountKey(job.room, job.identity))) ?? '0', 10);
        activeCounts.set(mapKey, count);
      }

      let claimedJobJson: string | null = null;
      let claimedJob: EgressJob | null = null;
      for (let c = 0; c < candidates.length; c += 2) {
        const jobJson = candidates[c];
        let job: EgressJob;
        try { job = JSON.parse(jobJson); } catch { continue; }

        const stillGated = await redis.exists(roomGraceKey(job.room));
        if (stillGated) {
          const startStr = await redis.get(roomGraceStartKey(job.room));
          const elapsed = startStr ? Date.now() - parseInt(startStr, 10) : 0;
          if (elapsed < MAX_ENQUEUE_GRACE_MS) continue; // burst still settling, wait
          // else: capped out (e.g. a track that's simply never coming) - proceed anyway
        }

        // Teacher's own camera+mic are the hard floor - never deferred for anyone,
        // regardless of how many slots the teacher already holds. The fairness cap
        // below exists to stop one STUDENT from hogging every slot while another
        // student has zero; it must never apply to the teacher, or the teacher's
        // own 2nd track (typically camera, since mic wins the publish race) can get
        // starved behind a student's track forever - confirmed live: exactly this
        // happened once EGRESS_LIMIT was raised past 2, deferring the teacher's
        // camera in favor of a student who still had zero slots.
        const isTeacherJob = /-teacher$/i.test(job.identity);

        const myActiveCount = activeCounts.get(`${job.room}:${job.identity}`) ?? 0;
        if (!isTeacherJob && myActiveCount >= 1) {
          const someoneElseWaitingWithZero = parsedCandidates.some(
            (other) =>
              other.room === job.room &&
              other.identity !== job.identity &&
              !/-teacher$/i.test(other.identity) &&
              (activeCounts.get(`${other.room}:${other.identity}`) ?? 0) === 0,
          );
          if (someoneElseWaitingWithZero) continue;
        }

        claimedJobJson = jobJson;
        claimedJob = job;
        break;
      }

      if (!claimedJobJson || !claimedJob) break; // everything queued is gated or deferring to a zero-slot participant

      await redis.zrem(QUEUE_KEY, claimedJobJson);
      // Reflect this claim locally right away - startTrackEgressFromJob below is
      // fire-and-forget and won't increment activeCountKey in Redis until its
      // async LiveKit call resolves, so without this a single tick with multiple
      // open slots could claim more than the fairness cap allows for one identity.
      activeCounts.set(`${claimedJob.room}:${claimedJob.identity}`, (activeCounts.get(`${claimedJob.room}:${claimedJob.identity}`) ?? 0) + 1);

      console.log(`[Recording Queue] Processing job: ${claimedJob.trackType} for ${claimedJob.identity} in ${claimedJob.room}`);

      // Start the egress (async, don't wait for the whole thing - just the start)
      startTrackEgressFromJob(claimedJob).catch(err => {
        console.error(`[Recording Queue] Failed to start egress for ${claimedJob!.trackSid}:`, err.message);
      });
    }
  } catch (err: any) {
    console.error('[Recording Queue] processQueue error:', err.message);
  } finally {
    processorRunning = false;
  }
}

// ── Actually start the LiveKit TrackEgress (zero-transcode, per-track) ──────────
async function startTrackEgressFromJob(job: EgressJob): Promise<void> {
  const { DirectFileOutput, S3Upload } = require('livekit-server-sdk');
  const { room, trackSid, identity, trackType } = job;

  // Double-check dedup: if already active, abort
  const allActive = await redis.keys('recording:active:*');
  for (const key of allActive) {
    const data = await redis.hgetall(key);
    if (data.trackSid === trackSid && data.room === room) {
      console.log(`[Recording Queue] Egress for ${trackSid} already active, skipping.`);
      await redis.decr(pendingTracksKey(room, identity));
      return;
    }
  }

  const isAudio = trackType === 'microphone' || trackType === 'screen_audio';
  const ext = isAudio ? 'ogg' : 'webm';
  const safeIdentity = identity.replace(/[^a-z0-9-]/gi, '_');
  const filepath = `recordings/flexstudy-${room}-${safeIdentity}-${trackType}-${Date.now()}.${ext}`;

  const fileOutput = new DirectFileOutput({
    filepath,
    output: {
      case: 's3',
      value: new S3Upload({
        bucket: s3Bucket, region: s3Region, accessKey: s3AccessKey,
        secret: s3Secret, endpoint: s3Endpoint, forcePathStyle: s3ForcePathStyle,
      }),
    },
  });

  if (trackType === 'screen') {
    const ok = await waitForTrackToBeVisible(room, identity, trackSid, 5000);
    if (!ok) console.warn(`[Recording] Screen track ${trackSid} not visible after wait; starting anyway.`);
  }

  // Increment slot BEFORE calling LiveKit (prevents race conditions in the processor)
  await redis.incr(SLOTS_KEY);

  let egressInfo: any;
  // Real-world instant LiveKit actually accepted the egress - this is frame 0's
  // true timestamp, as opposed to job.enqueuedAt which can be much earlier if the
  // job sat queued waiting for a free slot.
  let actualStartedAt: number;
  try {
    console.log(`[Recording] Calling startTrackEgress for track=${trackSid} (${trackType}) in room=${room}`);
    egressInfo = await egressClient.startTrackEgress(room, fileOutput, trackSid);
    actualStartedAt = Date.now();
  } catch (err: any) {
    // Roll back the slot increment on failure
    await redis.decr(SLOTS_KEY);

    const msg = String(err?.message ?? err).toLowerCase();
    if (msg.includes('requested room does not exist')) {
      console.log(`[Recording] Track ${trackSid} aborted - room already closed.`);
      await redis.del(queuedFlagKey(room, trackSid));
      await redis.decr(pendingTracksKey(room, identity));
    } else if (msg.includes('concurrent egress')) {
      // Put back in queue with a slight delay (re-enqueue with same priority).
      // This job is still legitimately pending - do NOT clear queuedFlagKey or
      // decrement pendingTracksKey here. Doing so previously caused two real bugs:
      // (1) pendingTracksKey could hit 0 and fire a premature all_tracks_confirmed
      // while this track hadn't actually recorded anything yet, and (2) clearing
      // queuedFlagKey opened a ~2s dedup gap where a concurrent proactive scan
      // could enqueue a second duplicate job for the same track.
      console.warn(`[Recording] Concurrent limit hit for ${trackSid}, re-queuing...`);
      setTimeout(() => {
        redis.zadd(QUEUE_KEY, job.priority, JSON.stringify(job)).catch(() => {});
      }, 2000);
    } else if (isQuotaExceeded(err)) {
      console.error('[Recording] QUOTA EXHAUSTED: egress minutes exceeded.');
      await logIncident(room, identity, 'RECORDING_FAILED', { reason: 'quota_exceeded', trackType });
      await redis.del(queuedFlagKey(room, trackSid));
      await redis.decr(pendingTracksKey(room, identity));
    } else {
      console.error(`[Recording] FATAL error for ${trackSid}:`, err.message);
      await logIncident(room, identity, 'RECORDING_FAILED', { reason: err.message, trackType });
      await redis.del(queuedFlagKey(room, trackSid));
      await redis.decr(pendingTracksKey(room, identity));
    }
    return;
  }

  // Store active egress metadata in Redis
  await redis.hset(activeEgressKey(egressInfo.egressId), {
    room, trackSid, identity, trackType,
    // Use the track's real publish time (captured server-side the instant the
    // track_published webhook arrived), not the time this particular attempt
    // finally got past LiveKit's concurrent-egress limit - a track can sit
    // queued for many seconds (or longer) waiting for a slot, and using
    // Date.now() here would report a recording start time far later than the
    // participant's camera/mic actually turned on.
    startedAt: job.enqueuedAt.toString(),
    actualStartedAt: actualStartedAt.toString(),
    filepath,
  });

  // Compute segment index for this track (0 = first recording of this track kind, 1 = after a rejoin, etc.)
  const priorSegments = await db.select({ count: count() })
    .from(classRecordings)
    .where(and(
      eq(classRecordings.classId, room),
      eq(classRecordings.identity, `${identity}_[${trackType}]`),
    ));
  const segmentIndex = Number(priorSegments[0]?.count ?? 0);

  const publicUrl = buildS3PublicUrl(filepath);
  await db.insert(classRecordings).values({
    classId: room,
    egressId: egressInfo.egressId,
    type: 'TRACK',
    trackType,
    identity: `${identity}_[${trackType}]`,
    url: publicUrl,
    // Same reasoning as the Redis metadata above: job.enqueuedAt is the real,
    // server-captured track-publish time, not whenever this attempt happened
    // to clear LiveKit's concurrent-egress limit.
    startedAt: job.enqueuedAt,
    actualStartedAt,
    segmentIndex,
  }).onConflictDoNothing();

  // Do NOT clear the queued/dedup flag here - it stays set while the track is
  // actively recording (cleared only in onEgressEnded, once it genuinely finishes).
  // Clearing it on start used to let the proactive scan's 5-attempt retry loop
  // (which re-enqueues every visible track each pass, on purpose, to catch tracks
  // that publish a couple seconds late) silently add a duplicate queue entry for a
  // track that was already actively recording, inflating pendingTracksKey with
  // nothing real behind it.
  await redis.decr(pendingTracksKey(room, identity));
  await redis.incr(activeCountKey(room, identity));
  await redis.expire(activeCountKey(room, identity), 21600);

  console.log(`[Recording] Egress started: ${egressInfo.egressId} for ${trackType} / ${identity} (segment ${segmentIndex})`);

  // Tell the client this specific track just left the "queued" state - the classroom
  // UI uses this to unblock the Leave/End button, which stays disabled while any of
  // the participant's own tracks are still waiting for a turn (so nobody can leave
  // before their track has even had a chance to record).
  await redis.publish(`classroom:chat:${room}`, JSON.stringify({
    event: 'recording_started',
    identity,
    trackType,
    room,
  }));
}

// ── Shared by the webhook route and the reconciliation loop: records when an
// egress actually ended, then runs the slot-release/confirmation logic ──────────
async function handleEgressEnded(egressId: string, room: string, endedAt?: number): Promise<void> {
  if (endedAt) {
    await db.update(classRecordings)
      .set({ endedAt })
      .where(eq(classRecordings.egressId, egressId));
  }
  await onEgressEnded(egressId, room);
}

// ── Called by the webhook on egress_ended - decrements slot + publishes confirmation ──
async function onEgressEnded(egressId: string, room: string): Promise<void> {
  const key = activeEgressKey(egressId);
  const data = await redis.hgetall(key);
  if (!data || Object.keys(data).length === 0) {
    // egressId not tracked by us - decrement slot anyway conservatively
    const cur = parseInt((await redis.get(SLOTS_KEY)) ?? '0', 10);
    if (cur > 0) await redis.decr(SLOTS_KEY);
    return;
  }

  await redis.del(key);
  const cur = parseInt((await redis.get(SLOTS_KEY)) ?? '0', 10);
  if (cur > 0) await redis.decr(SLOTS_KEY);

  // Now that this track has genuinely finished, release the dedup flag so a
  // future republish (rejoin, new segment) of the same trackSid could enqueue
  // again if it ever needed to - kept set while active specifically to stop the
  // proactive scan from re-enqueueing an already-recording track as a duplicate.
  if (data.trackSid) {
    await redis.del(queuedFlagKey(room, data.trackSid));
  }

  const identity = data.identity ?? '';
  // Tracks how many of this identity's OTHER tracks are still actively recording
  // right now (as opposed to pendingTracksKey below, which only tracks jobs that
  // haven't STARTED yet) - read before the "all tracks confirmed" check further
  // down needs it.
  let activeRemaining = 0;
  if (identity) {
    const curCount = parseInt((await redis.get(activeCountKey(room, identity))) ?? '0', 10);
    if (curCount > 0) await redis.decr(activeCountKey(room, identity));
    activeRemaining = Math.max(0, curCount - 1);
  }
  console.log(`[Recording] Egress ended: ${egressId} for ${identity} in ${room}`);

  // Publish recording_confirmed for this participant - rides the same
  // classroom:chat:${room} pub/sub channel chat-webhook-service's ws-controllers.ts
  // already relays to connected WS clients, so no new transport is needed.
  await redis.publish(`classroom:chat:${room}`, JSON.stringify({
    event: 'recording_confirmed',
    egressId,
    identity,
    trackType: data.trackType,
    room,
  }));

  // Check if this identity has any remaining pending tracks - if none, all confirmed.
  // MUST also require activeRemaining <= 0: pendingTracksKey alone only tells us
  // no queued track is waiting to START - it says nothing about tracks that
  // already started and are still actively recording. A participant with mic
  // actively recording and camera queued would clear pendingTracksKey the moment
  // camera STARTS (long before either track has actually ended); if mic's egress
  // then ends for any ordinary mid-class reason (camera/mic toggled off, a segment
  // boundary, a brief network blip triggering republish), this fired
  // all_tracks_confirmed while camera was still live. The student's own
  // classroom client treats its own identity's all_tracks_confirmed as "recording
  // fully saved, safe to auto-disconnect" (see StudentClassroom.tsx's graceful-exit
  // flow) - so this alone was silently kicking students out of a still-active
  // class, most visibly right after a teacher-initiated mute (camera/mic off
  // unpublishes the track, ending its egress) but really any time a track's
  // recording ended while a sibling track was still going.
  const remaining = parseInt((await redis.get(pendingTracksKey(room, identity))) ?? '0', 10);
  if (remaining <= 0 && activeRemaining <= 0) {
    await redis.publish(`classroom:chat:${room}`, JSON.stringify({
      event: 'all_tracks_confirmed',
      identity,
      room,
    }));
    // Resolve any open incident for this participant
    try {
      await db.update(recordingIncidents)
        .set({ resolved: true })
        .where(and(
          eq(recordingIncidents.classId, room),
          eq(recordingIncidents.participantIdentity, identity),
        ));
    } catch {}
  }
}

// ── Cancel all pending queue items for a room ───────────────────────────────────
async function cancelRoomQueue(room: string): Promise<number> {
  const allJobs = await redis.zrange(QUEUE_KEY, 0, -1);
  let removed = 0;
  const affectedIdentities = new Set<string>();
  for (const jobJson of allJobs) {
    try {
      const job = JSON.parse(jobJson) as EgressJob;
      if (job.room === room) {
        await redis.zrem(QUEUE_KEY, jobJson);
        await redis.del(queuedFlagKey(room, job.trackSid));
        await redis.decr(pendingTracksKey(room, job.identity));
        affectedIdentities.add(job.identity);
        removed++;
      }
    } catch {}
  }
  // Unlike cancelParticipantQueue (one identity, called when that person leaves),
  // this cancels jobs belonging to whoever still has one queued when the room ends
  // - without notifying them, their client's queuedTrackTypes state never clears,
  // so Leave/End stays permanently disabled on a wait that's already been given up
  // on server-side. Confirmed live: this exact gap left a teacher's Leave button
  // stuck on "Waiting for your camera recording to start" indefinitely.
  for (const identity of affectedIdentities) {
    const remaining = parseInt((await redis.get(pendingTracksKey(room, identity))) ?? '0', 10);
    const activeRemaining = parseInt((await redis.get(activeCountKey(room, identity))) ?? '0', 10);
    if (remaining <= 0 && activeRemaining <= 0) {
      await redis.publish(`classroom:chat:${room}`, JSON.stringify({ event: 'all_tracks_confirmed', identity, room }));
    }
  }
  console.log(`[Recording] Cancelled ${removed} queued jobs for room ${room}`);
  return removed;
}

// ── Cancel one participant's still-queued (not yet started) jobs ────────────────
// Called when a participant leaves (webhook's participant_left) - if EGRESS_LIMIT
// is smaller than the number of tracks a class needs (the common case: 2 slots vs.
// 4 tracks for a 2-person class with camera+mic), a participant's own tracks can
// still be sitting in the queue, never started, when they disconnect. Left alone,
// the queue would eventually try to start egress on a trackSid that's already been
// unpublished - wasting a slot on a track with no media to capture instead of
// giving that slot to someone whose track is still actually live. This also lets
// their own graceful-exit modal resolve properly instead of always hitting its 30s
// timeout: if cancelling was the last pending track, publish all_tracks_confirmed
// exactly like a real completion would.
async function cancelParticipantQueue(room: string, identity: string): Promise<number> {
  const allJobs = await redis.zrange(QUEUE_KEY, 0, -1);
  let removed = 0;
  for (const jobJson of allJobs) {
    try {
      const job = JSON.parse(jobJson) as EgressJob;
      if (job.room === room && job.identity === identity) {
        await redis.zrem(QUEUE_KEY, jobJson);
        await redis.del(queuedFlagKey(room, job.trackSid));
        await redis.decr(pendingTracksKey(room, identity));
        removed++;
      }
    } catch {}
  }
  if (removed > 0) {
    console.log(`[Recording] Cancelled ${removed} still-queued job(s) for ${identity} (left before their turn) in room ${room}`);
    const remaining = parseInt((await redis.get(pendingTracksKey(room, identity))) ?? '0', 10);
    const activeRemaining = parseInt((await redis.get(activeCountKey(room, identity))) ?? '0', 10);
    if (remaining <= 0 && activeRemaining <= 0) {
      await redis.publish(`classroom:chat:${room}`, JSON.stringify({ event: 'all_tracks_confirmed', identity, room }));
    }
  }
  return removed;
}

// ── Reconciliation: self-heal stuck egress slots ─────────────────────────────────
// egress_ended only reaches us via LiveKit's webhook - if that webhook is ever
// missed or unreachable (dropped delivery, tunnel down in local dev, etc.) a slot
// stays "active" in Redis forever, permanently blocking the queue at EGRESS_LIMIT.
// This runs independently of the webhook: it asks LiveKit directly whether each
// egress we think is active is actually still running, and releases the slot
// (running the same cleanup egress_ended would have) if not.
const RECONCILE_INTERVAL_MS = 30000;
let reconciling = false;

async function reconcileStaleEgresses() {
  if (reconciling) return;
  reconciling = true;
  try {
    const activeKeys = await redis.keys('recording:active:*');
    for (const key of activeKeys) {
      const egressId = key.replace('recording:active:', '');
      const data = await redis.hgetall(key);
      if (!data.room) continue;

      let stillRunning = false;
      try {
        const results = await egressClient.listEgress({ egressId });
        const info = results[0];
        if (info) {
          const status = String(info.status);
          stillRunning = !['EGRESS_COMPLETE', 'EGRESS_FAILED', 'EGRESS_ABORTED', '3', '4', '5'].includes(status);
        }
        // If listEgress returns nothing, LiveKit no longer knows about this egress
        // (purged or never existed from its perspective) - treat as ended.
      } catch {
        // Lookup failed (LiveKit API hiccup) - leave it for the next reconcile pass
        // rather than guessing; a transient API error shouldn't release a real slot.
        continue;
      }

      if (!stillRunning) {
        console.log(`[Recording] Reconciliation: ${egressId} is no longer running on LiveKit, releasing slot.`);
        await handleEgressEnded(egressId, data.room, Date.now());
      }
    }
  } catch (err: any) {
    console.error('[Recording] reconcileStaleEgresses error:', err.message);
  } finally {
    reconciling = false;
  }
}

// ── Log a recording incident to DB ──────────────────────────────────────────────
async function logIncident(
  classId: string,
  participantIdentity: string,
  incidentType: string,
  metadata: Record<string, any>,
) {
  try {
    await db.insert(recordingIncidents).values({
      classId,
      participantIdentity,
      incidentType,
      metadata: JSON.stringify({ ...metadata, timestamp: Date.now() }),
    });
    console.log(`[Recording] Incident logged: ${incidentType} for ${participantIdentity} in ${classId}`);

    // Broadcast incident to the classroom pub/sub channel so the UI can show a badge
    await redis.publish(`classroom:chat:${classId}`, JSON.stringify({
      event: 'recording_incident',
      identity: participantIdentity,
      incidentType,
      classId,
    }));
  } catch (err: any) {
    console.warn('[Recording] Failed to log incident:', err.message);
  }
}

// ── Dead-class watchdog ──────────────────────────────────────────────────────────
// A class occasionally gets stuck in status ACTIVE forever - the teacher's app
// crashes or loses network before ever calling endClass, so the room empties
// out but the DB row (and the "Live" badge every frontend renders off it)
// never clears, sometimes for days. This polls every ACTIVE class, tracks how
// long its LiveKit room has had zero real participants (an "EG_" identity is
// the recording egress bot, not a real occupant), and force-closes anything
// empty for DEAD_CLASS_EMPTY_MS straight - same teardown terminateClass does
// (controllers.ts), minus the admin-attribution broadcast, since nobody's
// there to see it. Plain setInterval, not node-cron - see healthCheckJob.ts's
// comment on node-cron double-firing unexplained in this container.
const DEAD_CLASS_EMPTY_MS = 30 * 60 * 1000;
const DEAD_CLASS_CHECK_INTERVAL_MS = 60 * 1000;
const emptySinceKey = (classId: string) => `deadclass:emptysince:${classId}`;

// Composite identity stored on classRecordings rows is `${identity}_[${trackType}]`
// (see startTrackEgressFromJob and /api/client-recording/init) - split back out
// so the incident's participantIdentity matches the bare LiveKit identity
// convention every other incident log already uses.
function splitCompositeIdentity(composite: string | null): { identity: string; trackType: string | null } {
  const match = composite?.match(/^(.*)_\[(.+)\]$/);
  return match ? { identity: match[1], trackType: match[2] } : { identity: composite ?? 'unknown', trackType: null };
}

// A client-mode class's teacher tab is the ONLY thing ever going to upload
// anyone's tracks - if the room ends up empty/abandoned (teacher's tab
// crashed or closed without a clean End Class), any classRecordings row still
// sitting with endedAt=null has genuinely no chance of ever completing. Logs
// one CLIENT_RECORDING_LOST incident per such row (skipped if one's already
// there - the beforeunload beacon usually beats this to it, this is just the
// backstop for when that beacon never landed) so the REC page's placeholder
// tile (see getSessionRecording) surfaces it instead of it just staying
// silently missing forever.
async function sweepUnfinishedClientRecordings(classId: string) {
  try {
    const classRow = await db.select({ recordingMode: classes.recordingMode }).from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRow[0]?.recordingMode !== 'client' && classRow[0]?.recordingMode !== 'economy') return;

    const unfinished = await db.select({ identity: classRecordings.identity, trackType: classRecordings.trackType })
      .from(classRecordings)
      .where(and(eq(classRecordings.classId, classId), eq(classRecordings.source, 'client'), isNull(classRecordings.endedAt)));
    if (unfinished.length === 0) return;

    const existingIncidents = await db.select({ participantIdentity: recordingIncidents.participantIdentity, metadata: recordingIncidents.metadata })
      .from(recordingIncidents)
      .where(and(eq(recordingIncidents.classId, classId), eq(recordingIncidents.incidentType, 'CLIENT_RECORDING_LOST')));
    const alreadyReported = new Set(existingIncidents.map((i) => {
      try { return `${i.participantIdentity}:${JSON.parse(i.metadata || '{}').trackType}`; } catch { return `${i.participantIdentity}:`; }
    }));

    for (const row of unfinished) {
      const { identity, trackType } = splitCompositeIdentity(row.identity);
      const key = `${identity}:${trackType ?? row.trackType}`;
      if (alreadyReported.has(key)) continue;
      await logIncident(classId, identity, 'CLIENT_RECORDING_LOST', { trackType: trackType ?? row.trackType, reason: 'watchdog_swept_abandoned_room' });
    }
  } catch (err: any) {
    console.warn(`[Dead Class Watchdog] sweepUnfinishedClientRecordings error for ${classId}: ${err.message}`);
  }
}

async function closeAbandonedClass(classId: string) {
  console.log(`[Dead Class Watchdog] Closing abandoned class ${classId} (empty ${DEAD_CLASS_EMPTY_MS / 60000}+ min).`);
  await sweepUnfinishedClientRecordings(classId);
  await cancelRoomQueue(classId);
  try {
    await roomService.deleteRoom(classId);
  } catch (err: any) {
    console.warn(`[Dead Class Watchdog] Room delete for ${classId} (may already be gone): ${err.message}`);
  }

  const endedAt = new Date();
  await db.update(classes).set({ status: 'COMPLETED', endedAt }).where(eq(classes.id, classId));
  await db.update(timetables).set({ status: 'COMPLETED' }).where(eq(timetables.classId, classId));

  try {
    await db.insert(recordingIncidents).values({
      classId,
      participantIdentity: 'system',
      incidentType: 'AUTO_CLOSED_ABANDONED',
      metadata: JSON.stringify({ reason: `No participants for ${DEAD_CLASS_EMPTY_MS / 60000}+ minutes`, closedAt: endedAt.getTime() }),
      resolved: true,
    });
  } catch (err: any) {
    console.warn(`[Dead Class Watchdog] Failed to log incident for ${classId}: ${err.message}`);
  }

  try {
    await invalidateCachePattern('schedule:*');
  } catch (err: any) {
    console.warn(`[Dead Class Watchdog] Failed to invalidate cache for ${classId}: ${err.message}`);
  }

  await redis.del(emptySinceKey(classId));
}

// Per-class check, factored out of runDeadClassWatchdog's loop so it's
// independently callable/testable - `deps.listParticipants` lets a test
// inject a stub without touching the real LiveKit client or the interval
// loop below, and without affecting any other class.
export async function checkDeadClassOnce(
  classId: string,
  deps: { listParticipants?: (roomName: string) => Promise<{ identity: string }[]> } = {},
): Promise<'clear' | 'confirmed-empty' | 'closed' | 'error-treated-as-empty'> {
  const listParticipants = deps.listParticipants ?? ((id: string) => roomService.listParticipants(id));
  let participantCount = 0;
  let apiErrored = false;
  try {
    const participants = await listParticipants(classId);
    participantCount = participants.filter((p) => !p.identity.startsWith('EG_')).length;
  } catch (err: any) {
    // Any failure here (network blip, LiveKit rate limit, timeout, or a
    // genuine "room not found") is treated the SAME as "zero participants
    // this tick" - never an immediate kill. A genuinely-abandoned/deleted
    // room keeps failing or reading empty on every subsequent 60s check
    // too, so it still gets closed via the same 5-minute debounce below,
    // just not instantly; a transient error self-heals the moment the next
    // check succeeds and finds real participants, clearing the timer.
    // Confirmed live (2026-08-20, class b03b1bb1): the previous version
    // treated ANY error here as "room definitely gone" and closed
    // immediately - killed a class with two actively-connected
    // participants the instant one listParticipants() call happened to
    // fail, force-disconnecting both mid-session and splitting the
    // recording when they manually rejoined afterward.
    apiErrored = true;
  }

  if (participantCount > 0) {
    await redis.del(emptySinceKey(classId));
    return 'clear';
  }

  const existingSince = await redis.get(emptySinceKey(classId));
  if (!existingSince) {
    await redis.set(emptySinceKey(classId), String(Date.now()));
    return apiErrored ? 'error-treated-as-empty' : 'confirmed-empty';
  }
  if (Date.now() - Number(existingSince) >= DEAD_CLASS_EMPTY_MS) {
    await closeAbandonedClass(classId);
    return 'closed';
  }
  return apiErrored ? 'error-treated-as-empty' : 'confirmed-empty';
}

async function runDeadClassWatchdog() {
  try {
    const activeClasses = await db.select({ id: classes.id }).from(classes).where(eq(classes.status, 'ACTIVE'));
    for (const cls of activeClasses) {
      try {
        await checkDeadClassOnce(cls.id);
      } catch (err: any) {
        console.error(`[Dead Class Watchdog] Error checking class ${cls.id}:`, err.message);
      }
    }
  } catch (err: any) {
    console.error('[Dead Class Watchdog] Query error:', err.message);
  }
}

// ── Start the queue processor + stale-egress reconciliation ─────────────────────
setInterval(processQueue, 500);
setInterval(reconcileStaleEgresses, RECONCILE_INTERVAL_MS);
setInterval(runDeadClassWatchdog, DEAD_CLASS_CHECK_INTERVAL_MS);
runDeadClassWatchdog(); // also run once immediately at boot, don't wait a full interval for an already-stuck class

// ── HTTP Server ──────────────────────────────────────────────────────────────────
const app = new Elysia()
  .use(cors())
  .onError(({ code, error, set, request }: any) => {
    console.error(`[Recording Service Error] (${code}) for ${request?.method} ${request?.url}:`, error);
    return { success: false, error: error.message };
  })

  // Proactive scan: enqueue recording for all existing participants when recording is enabled
  .post('/api/start-recording', async ({ body, headers, set }: any) => {
    try {
      const caller = await verifyToken(headers['authorization']);
      if (!caller.roles.includes('TEACHER') && !caller.roles.includes('ADMIN')) {
        set.status = 403;
        return { success: false, error: 'Forbidden: teacher or admin only.' };
      }
    } catch (err: any) {
      set.status = 401;
      return { success: false, error: err.message };
    }

    const { room, startedAt } = body;
    if (!room) return { success: false, error: 'Missing room parameter' };

    try {
      // `room` is the classId - the class's own recordingEnabled column (set at
      // schedule-generation time from the batch/bundle policy) is the actual
      // enforcement point, re-checked here rather than trusted from the caller,
      // since this endpoint is reachable through the gateway, not just internally.
      const gateRow = await db.select({ recordingEnabled: classes.recordingEnabled }).from(classes).where(eq(classes.id, room)).limit(1);
      if (gateRow[0]?.recordingEnabled === false) {
        return { success: false, error: 'Recording is disabled for this class.' };
      }

      // Teacher has opted in - mark recording ACTIVE for this room so the
      // webhook per-track path (below) will now capture tracks. Nothing was
      // recorded before this point.
      await redis.set(roomRecordingActiveKey(room), '1', 'EX', ROOM_RECORDING_ACTIVE_TTL_SEC);

      if (startedAt) {
        const existingClass = await db.select().from(classes).where(eq(classes.id, room)).limit(1);
        const nextStartedAt = Number(startedAt);
        if (existingClass.length > 0 && (!existingClass[0].recordingStartedAt || nextStartedAt < existingClass[0].recordingStartedAt)) {
          await db.update(classes).set({ recordingStartedAt: nextStartedAt }).where(eq(classes.id, room));
        }
      }

      // Run all 5 attempts regardless of whether earlier ones found anything -
      // tracks don't all publish at once (mic commonly publishes before camera),
      // so stopping at the first hit missed tracks that were still a couple
      // seconds away from publishing. enqueueTrackRecording already dedupes
      // (queuedFlagKey), so re-scanning already-queued tracks is a harmless no-op.
      for (let attempt = 0; attempt < 5; attempt++) {
        const participants = await roomService.listParticipants(room);
        for (const p of participants) {
          if (p.identity.startsWith('EG_')) continue;
          for (const t of p.tracks) {
            const source = normalizeTrackSource(t.source, t.name);
            if (source === 'camera' || source === 'microphone' || source === 'screen' || source === 'screen_audio') {
              const priority = getJobPriority(p.identity, source);
              await enqueueTrackRecording({ room, trackSid: t.sid, identity: p.identity, trackType: source, priority, enqueuedAt: Date.now() });
            }
          }
        }
        if (attempt < 4) await new Promise(r => setTimeout(r, 2000));
      }

      return { success: true, message: 'Proactive scan complete.' };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }, { body: t.Object({ room: t.String(), startedAt: t.Optional(t.Any()), mode: t.Optional(t.String()) }) })

  // Enqueue a specific track for recording (called by webhook on track_published)
  .post('/api/start-track-recording', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room, trackId, identity, trackType } = body;

    // Same server-side gate as /api/start-recording above - re-checked here too
    // since the webhook already filters this (see webhook.ts track_published),
    // but this endpoint is itself reachable through the gateway independently of
    // the webhook, so the check has to live here to actually be unbypassable.
    const gateRow = await db.select({ recordingEnabled: classes.recordingEnabled }).from(classes).where(eq(classes.id, room)).limit(1);
    if (gateRow[0]?.recordingEnabled === false) {
      return { success: false, error: 'Recording is disabled for this class.' };
    }

    // Opt-in gate: only capture this track if the teacher has actually started
    // recording for this room (see roomRecordingActiveKey). Without this, the
    // track_published webhook force-recorded every session whose class merely
    // *allowed* recording - the bug this fixes. A track that publishes before
    // the teacher hits Record is intentionally skipped; the proactive scan in
    // /api/start-recording re-enqueues any already-published tracks at the
    // moment recording is turned on.
    const recordingActive = await redis.get(roomRecordingActiveKey(room));
    if (!recordingActive) {
      return { success: true, queued: false, reason: 'recording-not-started' };
    }

    const normalizedTrackType = trackType === 'screen_share' ? 'screen' : (trackType || 'unknown');
    const priority = getJobPriority(identity, normalizedTrackType);

    const result = await enqueueTrackRecording({
      room, trackSid: trackId, identity, trackType: normalizedTrackType, priority, enqueuedAt: Date.now(),
    });

    return { success: true, ...result };
  }, { body: t.Object({ room: t.String(), trackId: t.String(), identity: t.String(), trackType: t.Optional(t.String()) }) })

  // Called by webhook on egress_ended - updates DB + notifies frontend
  .post('/api/egress-ended', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { egressId, room, endedAt } = body;
    if (egressId && room) {
      await handleEgressEnded(egressId, room, endedAt ? Number(endedAt) : undefined);
    }
    return { success: true };
  }, { body: t.Object({ egressId: t.Optional(t.String()), room: t.Optional(t.String()), endedAt: t.Optional(t.Any()), url: t.Optional(t.String()) }) })

  // Backward-compat alias for the old clear-track-recording name
  .post('/api/clear-track-recording', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { egressId, room } = body;
    if (egressId && room) {
      await handleEgressEnded(egressId, room);
    }
    return { success: true };
  }, { body: t.Object({ egressId: t.Optional(t.String()), trackId: t.Optional(t.String()), room: t.Optional(t.String()) }) })

  // ── Client-side recording (teacher's browser captures + uploads directly to
  // S3 via MediaRecorder) - see frontends/host/src/lib/clientRecorder.ts for
  // the browser side. Bearer-token auth (teacher owns the class, or admin),
  // not the internal-secret pattern, since the browser calls these directly. ──

  // Starts one track's multipart upload. Called by clientRecorder.ts the
  // moment its local queue claims a slot for that track.
  .post('/api/client-recording/init', async ({ body, headers, set }: any) => {
    const { classId, identity, trackType } = body;

    const gate = await assertTeacherOwnsClass(headers, classId);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const classRow = await db.select({ recordingMode: classes.recordingMode }).from(classes).where(eq(classes.id, classId)).limit(1);
    if (classRow.length === 0) { set.status = 404; return { success: false, error: 'Class not found.' }; }
    if (classRow[0].recordingMode !== 'client' && classRow[0].recordingMode !== 'economy') {
      set.status = 400;
      return { success: false, error: 'This class is not configured for client-side recording.' };
    }

    // Same filename convention as startTrackEgressFromJob above, EXCEPT the
    // extension: LiveKit's egress writes audio-only tracks as .ogg, but
    // MediaRecorder in every browser only ever produces a webm container
    // (even for audio-only input) - there's no way to get a real Ogg
    // container client-side, so always .webm here regardless of track type.
    // Harmless either way (nothing parses the extension for playback - the
    // signed URL/<video>/<audio> element reads real bytes, not the filename).
    const safeIdentity = String(identity).replace(/[^a-z0-9-]/gi, '_');
    const filepath = `recordings/flexstudy-${classId}-${safeIdentity}-${trackType}-${Date.now()}.webm`;

    let uploadId: string;
    try {
      const created = await clientRecordingS3.send(new CreateMultipartUploadCommand({ Bucket: s3Bucket, Key: filepath }));
      if (!created.UploadId) throw new Error('No UploadId returned');
      uploadId = created.UploadId;
    } catch (err: any) {
      set.status = 500;
      return { success: false, error: `Failed to start upload: ${err.message}` };
    }

    // Same segment-numbering query startTrackEgressFromJob already uses - a
    // rejoin/republish of the same identity+trackType increments cleanly, the
    // replay player needs zero changes.
    const priorSegments = await db.select({ count: count() })
      .from(classRecordings)
      .where(and(eq(classRecordings.classId, classId), eq(classRecordings.identity, `${identity}_[${trackType}]`)));
    const segmentIndex = Number(priorSegments[0]?.count ?? 0);

    // Inserted now (start), same as the egress path - endedAt fills in on
    // /complete, mirroring onEgressEnded.
    const now = Date.now();
    const [row] = await db.insert(classRecordings).values({
      classId,
      egressId: `client-${identity}-${trackType}-${now}`,
      type: 'TRACK',
      trackType,
      identity: `${identity}_[${trackType}]`,
      url: buildS3PublicUrl(filepath),
      startedAt: now,
      actualStartedAt: now,
      segmentIndex,
      source: 'client',
    }).returning();

    return { success: true, uploadId, key: filepath, recordingId: row.id };
  }, { body: t.Object({ classId: t.String(), identity: t.String(), trackType: t.String() }) })

  // Presigns one multipart UploadPart URL. Called once per MediaRecorder chunk.
  .post('/api/client-recording/part-url', async ({ body, headers, set }: any) => {
    const { classId, key, uploadId, partNumber } = body;
    const gate = await assertTeacherOwnsClass(headers, classId);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    try {
      const signedUrl = await presignS3(clientRecordingS3, new UploadPartCommand({
        Bucket: s3Bucket, Key: key, UploadId: uploadId, PartNumber: partNumber,
      }), { expiresIn: 900 });
      return { success: true, signedUrl };
    } catch (err: any) {
      set.status = 500;
      return { success: false, error: err.message };
    }
  }, { body: t.Object({ classId: t.String(), key: t.String(), uploadId: t.String(), partNumber: t.Number() }) })

  // Finalizes one track's upload once its MediaRecorder has stopped (track
  // unpublished, or the teacher ended class/left). Mirrors onEgressEnded's
  // role, just triggered by the browser instead of a LiveKit webhook.
  .post('/api/client-recording/complete', async ({ body, headers, set }: any) => {
    const { classId, identity, trackType, recordingId, key, uploadId, parts, audioStats } = body;
    const gate = await assertTeacherOwnsClass(headers, classId);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    // Defense-in-depth backstop for clientRecorder.ts's own MIN_SEGMENT_MS
    // guard (frontends/host/src/lib/clientRecorder.ts) - a segment that
    // lived only a couple seconds routinely produces an undecodable webm
    // even though every part uploads fine, confirmed in prod. The browser
    // should already have dropped anything this short before ever calling
    // /complete, but a future caller (another client build, a bug, a
    // different app) could still send one - reject it here too rather than
    // trust the browser alone. Same threshold, same reasoning.
    const rowBefore = await db.select({ actualStartedAt: classRecordings.actualStartedAt, startedAt: classRecordings.startedAt })
      .from(classRecordings).where(eq(classRecordings.id, recordingId)).limit(1);
    const startedAtMs = Number(rowBefore[0]?.actualStartedAt ?? rowBefore[0]?.startedAt ?? 0);
    if (startedAtMs > 0 && Date.now() - startedAtMs < MIN_CLIENT_SEGMENT_MS) {
      try {
        await clientRecordingS3.send(new AbortMultipartUploadCommand({ Bucket: s3Bucket, Key: key, UploadId: uploadId }));
      } catch (err: any) {
        console.warn(`[Client Recording] Abort of too-short segment failed for ${key} (may already be gone): ${err.message}`);
      }
      // endedAt stays null -- same CLIENT_RECORDING_LOST sweep/placeholder
      // path a crash or retry-exhaustion already surfaces through.
      set.status = 200;
      return { success: false, error: 'Segment too short to save reliably; dropped.' };
    }

    try {
      await clientRecordingS3.send(new CompleteMultipartUploadCommand({
        Bucket: s3Bucket, Key: key, UploadId: uploadId,
        MultipartUpload: { Parts: parts.map((p: any) => ({ PartNumber: p.partNumber, ETag: p.etag })) },
      }));
    } catch (err: any) {
      set.status = 500;
      return { success: false, error: `Failed to complete upload: ${err.message}` };
    }

    const endedAt = Date.now();
    await db.update(classRecordings)
      .set({ endedAt, ...(audioStats ? { metadata: JSON.stringify({ audioStats }) } : {}) })
      .where(eq(classRecordings.id, recordingId));

    // Rides the same classroom:chat:${classId} channel chat-webhook-service
    // already relays, for parity with the egress path - actual progress in
    // client mode is driven locally by clientRecorder.ts's own queue state
    // (the teacher's tab already knows everything, no round-trip needed), so
    // nothing currently blocks on this event, but keeping it published costs
    // nothing and matches the shape anything else listening on this channel
    // already expects.
    await redis.publish(`classroom:chat:${classId}`, JSON.stringify({
      event: 'recording_confirmed', egressId: `client-${identity}-${trackType}`, identity, trackType, room: classId,
    }));

    return { success: true };
  }, { body: t.Object({
    classId: t.String(), identity: t.String(), trackType: t.Optional(t.String()),
    recordingId: t.String(), key: t.String(), uploadId: t.String(),
    parts: t.Array(t.Object({ partNumber: t.Number(), etag: t.String() })),
    audioStats: t.Optional(t.Object({ avgRms: t.Number(), silenceRatioPct: t.Number() })),
  }) })

  // Aborts an in-flight multipart upload (retry exhaustion, explicit cleanup).
  // The classRecordings row is left in place with endedAt still null -
  // exactly the signal the dead-class watchdog sweep and REC-page placeholder
  // (see closeAbandonedClass / getSessionRecording) key off to surface a
  // CLIENT_RECORDING_LOST incident instead of the track silently vanishing.
  .post('/api/client-recording/abort', async ({ body, headers, set }: any) => {
    const { classId, key, uploadId } = body;
    const gate = await assertTeacherOwnsClass(headers, classId);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    try {
      await clientRecordingS3.send(new AbortMultipartUploadCommand({ Bucket: s3Bucket, Key: key, UploadId: uploadId }));
    } catch (err: any) {
      console.warn(`[Client Recording] Abort failed for ${key} (may already be gone): ${err.message}`);
    }
    return { success: true };
  }, { body: t.Object({ classId: t.String(), key: t.String(), uploadId: t.String() }) })

  // Live-class moderation (internal-only, not gateway-exposed - called by
  // scheduling-service via shared/liveKitServiceClient.ts). Mutes a
  // participant's mic/cam/screen-share and - critically - revokes their
  // LiveKit publish permission for that source via canPublishSources, so the
  // student's client can't just re-toggle the track back on locally (a
  // plain mutePublishedTrack call is a one-shot flip the client can undo).
  // Passing `false` for a flag restores that source's publish permission.
  .post('/api/mute-participant', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room, identity, muteMic, muteCam, muteScreen } = body;
    if (!room || !identity) return { success: false, error: 'Missing room or identity' };
    try {
      const participant = await roomService.getParticipant(room, identity);

      const ALL_SOURCES = [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE, TrackSource.SCREEN_SHARE_AUDIO];
      const current = participant.permission?.canPublishSources ?? [];
      // Empty canPublishSources means "unrestricted" in LiveKit's model - treat
      // it as all sources allowed before applying this call's changes.
      let sources = current.length > 0 ? [...current] : [...ALL_SOURCES];
      const remove = (src: TrackSource) => { sources = sources.filter((s) => s !== src); };
      const add = (src: TrackSource) => { if (!sources.includes(src)) sources.push(src); };

      if (muteMic === true) remove(TrackSource.MICROPHONE);
      else if (muteMic === false) add(TrackSource.MICROPHONE);
      if (muteCam === true) remove(TrackSource.CAMERA);
      else if (muteCam === false) add(TrackSource.CAMERA);
      if (muteScreen === true) { remove(TrackSource.SCREEN_SHARE); remove(TrackSource.SCREEN_SHARE_AUDIO); }
      else if (muteScreen === false) { add(TrackSource.SCREEN_SHARE); add(TrackSource.SCREEN_SHARE_AUDIO); }

      await roomService.updateParticipant(room, identity, {
        permission: {
          canSubscribe: participant.permission?.canSubscribe ?? true,
          canPublish: true,
          canPublishData: participant.permission?.canPublishData ?? true,
          canPublishSources: sources,
        },
      });

      const muted: string[] = [];
      for (const t of participant.tracks) {
        const source = normalizeTrackSource(t.source, t.name);
        if ((source === 'microphone' && muteMic) || (source === 'camera' && muteCam) || ((source === 'screen' || source === 'screen_audio') && muteScreen)) {
          await roomService.mutePublishedTrack(room, identity, t.sid, true);
          muted.push(source);
        }
      }
      return { success: true, muted };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }, { body: t.Object({ room: t.String(), identity: t.String(), muteMic: t.Optional(t.Boolean()), muteCam: t.Optional(t.Boolean()), muteScreen: t.Optional(t.Boolean()) }) })

  // Removes a participant from the LiveKit room entirely (session-scoped kick).
  .post('/api/kick-participant', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room, identity } = body;
    if (!room || !identity) return { success: false, error: 'Missing room or identity' };
    try {
      await roomService.removeParticipant(room, identity);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }, { body: t.Object({ room: t.String(), identity: t.String() }) })

  // Cancel all pending recordings for a room (called before room deletion)
  .post('/api/cancel-room-queue', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room } = body;
    if (!room) return { success: false, error: 'Missing room' };
    const removed = await cancelRoomQueue(room);
    return { success: true, removedJobs: removed };
  }, { body: t.Object({ room: t.String() }) })

  // Cancel one participant's still-queued jobs. Called two ways: the internal
  // shared-secret from chat-webhook-service's participant_left handler, or a
  // real user bearer token from TeacherClassroom.tsx's graceful-exit call
  // (now attaches Authorization like every other endpoint it calls) - either
  // is accepted, since this is reachable through the gateway (see nginx.conf)
  // and used to be neither, which meant anyone who knew a room+identity could
  // grief that participant's queue entry.
  .post('/api/cancel-participant-queue', async ({ body, headers, set }: any) => {
    const internalGate = assertInternalCaller(headers);
    if (!internalGate.ok) {
      try {
        await verifyToken(headers['authorization']);
      } catch (err: any) {
        set.status = 401;
        return { success: false, error: err.message || 'Unauthorized.' };
      }
    }

    const { room, identity } = body;
    if (!room || !identity) return { success: false, error: 'Missing room or identity' };
    const removed = await cancelParticipantQueue(room, identity);
    return { success: true, removedJobs: removed };
  }, { body: t.Object({ room: t.String(), identity: t.String() }) })

  // Schedule a delayed room deletion (called when teacher ends class)
  .post('/api/schedule-room-deletion', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room, delayMs } = body;
    if (!room) return { success: false, error: 'Missing room' };

    const delay = Math.min(Number(delayMs ?? ROOM_DELETE_DELAY_MS), 600000); // max 10 minutes

    // First cancel all pending queued items
    await cancelRoomQueue(room);

    // A teacher reconnecting before this fires (see cancelScheduledRoomDeletion)
    // clears this same handle - replace rather than stack if one's already
    // pending for this room, so a rapid leave/rejoin/leave doesn't end up with
    // two deletions racing each other.
    cancelScheduledRoomDeletion(room);
    const timer = setTimeout(async () => {
      roomDeletionTimers.delete(room);
      // Teacher never came back within the grace period - only now is the class
      // actually ending, so this is the first moment students should be told.
      try {
        await broadcastClassEnding(room, 4000);
      } catch (err: any) {
        console.warn(`[Recording] Failed to broadcast class_ending before room deletion: ${err.message}`);
      }
      // This - not the room_finished webhook - is the authoritative place a
      // teacher-disconnect turns into an actually-completed class. LiveKit's
      // own empty-room detection frequently fires room_finished within
      // seconds of a lone participant leaving (confirmed live: a solo
      // teacher with no students got their class marked COMPLETED in under
      // a minute), which used to complete the class immediately and defeat
      // this entire grace period. See room_finished's handler in
      // chat-webhook-service/webhook.ts - it now checks room-deletion-pending
      // (this same timer map) and, while a grace timer is running, leaves
      // the DB alone and lets THIS callback be the one that finishes it.
      try {
        await db.update(classes)
          .set({ status: 'COMPLETED', endedAt: new Date() })
          .where(and(eq(classes.id, room), isNull(classes.endedAt)));
        await db.update(classes).set({ status: 'COMPLETED' }).where(eq(classes.id, room));
        await db.update(timetables).set({ status: 'COMPLETED' }).where(eq(timetables.classId, room));
        await invalidateCachePattern('schedule:*');
        await sweepUnfinishedClientRecordings(room);
      } catch (err: any) {
        console.error(`[Recording] Failed to mark class ${room} completed after grace period: ${err.message}`);
      }
      try {
        console.log(`[Recording] Executing scheduled room deletion for: ${room}`);
        await roomService.deleteRoom(room);
        console.log(`[Recording] Room ${room} deleted successfully.`);
      } catch (err: any) {
        console.warn(`[Recording] Room deletion error (may already be deleted): ${err.message}`);
      }
    }, delay);
    roomDeletionTimers.set(room, timer);

    return { success: true, message: `Room deletion scheduled in ${delay}ms` };
  }, { body: t.Object({ room: t.String(), delayMs: t.Optional(t.Any()) }) })

  // Lets chat-webhook-service's room_finished handler tell apart "LiveKit's
  // own empty-room detection closed this before our grace timer decided
  // anything" (pending: true - back off, the timer above owns completion)
  // from a genuine final completion (pending: false - safe to complete now).
  .post('/api/room-deletion-pending', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }
    const { room } = body;
    if (!room) return { success: false, error: 'Missing room' };
    return { success: true, pending: roomDeletionTimers.has(room) };
  }, { body: t.Object({ room: t.String() }) })

  // Defuses a pending /api/schedule-room-deletion for this room. Called by
  // chat-webhook-service the moment the teacher's `participant_joined` fires
  // again for a room that just scheduled a deletion - the deliberate-leave and
  // "briefly reconnecting" cases look identical at the moment of disconnect, so
  // schedule-room-deletion always arms the timer; this is what disarms it once
  // it's clear the teacher is actually back, before the class gets force-ended
  // and marked COMPLETED out from under everyone still in it.
  .post('/api/cancel-room-deletion', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room } = body;
    if (!room) return { success: false, error: 'Missing room' };
    const cancelled = cancelScheduledRoomDeletion(room);
    if (cancelled) console.log(`[Recording] Cancelled pending room deletion for: ${room} (teacher reconnected)`);
    return { success: true, cancelled };
  }, { body: t.Object({ room: t.String() }) })

  // Called by chat-webhook-service's `room_finished` LiveKit webhook handler
  // (webhook.ts) the moment a room actually closes - this is the fast, normal
  // completion path for almost every real class (fires within seconds of the
  // last participant disconnecting) and it flips classes.status straight to
  // COMPLETED. That matters here because sweepUnfinishedClientRecordings was
  // originally only ever called from THIS service's own closeAbandonedClass
  // (the slow, 5-minute dead-class watchdog, gated on status='ACTIVE') - once
  // room_finished beats the watchdog to COMPLETED (the overwhelmingly common
  // case), the watchdog's own query stops matching the class forever, and any
  // still-uploading client-mode track was left permanently orphaned: no
  // CLIENT_RECORDING_LOST incident, no REC-page placeholder, just silently
  // missing. Confirmed via a real crash test before this existed. Safe to
  // call unconditionally/redundantly (also still reachable from the watchdog
  // path) - sweepUnfinishedClientRecordings itself already dedupes against
  // any incident already logged for a given identity/trackType.
  .post('/api/sweep-unfinished-recordings', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }
    const { classId } = body;
    if (!classId) return { success: false, error: 'Missing classId' };
    await sweepUnfinishedClientRecordings(classId);
    return { success: true };
  }, { body: t.Object({ classId: t.String() }) })

  // Immediate safe delete (backward-compat alias - now just delegates)
  .post('/api/safe-delete-room', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room } = body;
    if (!room) return { success: false, error: 'Missing room' };

    await cancelRoomQueue(room);
    setTimeout(async () => {
      try {
        await roomService.deleteRoom(room);
        console.log(`[Recording] Room ${room} safely deleted.`);
      } catch (err: any) {
        console.warn(`[Recording] Safe delete error for ${room}:`, err.message);
      }
    }, 3000); // small delay to let any in-flight starts settle

    return { success: true, message: 'Room deletion queued safely.' };
  }, { body: t.Object({ room: t.String() }) })

  // Log a recording incident (tab close, crash, etc.) - sent via navigator.sendBeacon()
  // on beforeunload so it's guaranteed to fire even as the page is torn down;
  // sendBeacon cannot attach custom headers, so this route can't require a bearer
  // token. Kept intentionally lightweight/best-effort rather than exposing anything
  // sensitive (writes an incident row scoped to a classId, nothing is read back here).
  .post('/api/recording-incident', async ({ body }: any) => {
    const { classId, participantIdentity, incidentType, metadata } = body;
    if (!classId || !participantIdentity || !incidentType) {
      return { success: false, error: 'Missing required fields' };
    }
    await logIncident(classId, participantIdentity, incidentType, metadata ?? {});
    return { success: true };
  }, { body: t.Object({ classId: t.String(), participantIdentity: t.String(), incidentType: t.String(), metadata: t.Optional(t.Any()) }) })

  // Fetch incidents for a class (used by frontend to show "Recording Lost" badges)
  .get('/api/recording-incidents/:classId', async ({ params, headers, set }: any) => {
    try {
      await verifyToken(headers['authorization']);
    } catch (err: any) {
      set.status = 401;
      return { success: false, error: err.message };
    }
    const { classId } = params;
    try {
      const incidents = await db.select().from(recordingIncidents)
        .where(eq(recordingIncidents.classId, classId));
      return { success: true, incidents };
    } catch (err: any) {
      set.status = 500;
      return { success: false, error: err.message };
    }
  })

  // Debug: view current queue and slot state
  .get('/api/active-recordings', async ({ headers, set }: any) => {
    try {
      await verifyToken(headers['authorization']);
    } catch (err: any) {
      set.status = 401;
      return { success: false, error: err.message };
    }
    const slotsStr = await redis.get(SLOTS_KEY);
    const slots = parseInt(slotsStr ?? '0', 10);
    const queueLength = await redis.zcard(QUEUE_KEY);
    const activeKeys = await redis.keys('recording:active:*');
    const active: Record<string, any> = {};
    const roomSlots: Record<string, number> = {};
    for (const key of activeKeys) {
      const egressId = key.replace('recording:active:', '');
      const data = await redis.hgetall(key);
      active[egressId] = data;
      if (data.room) roomSlots[data.room] = (roomSlots[data.room] ?? 0) + 1;
    }
    return {
      success: true,
      activeSlots: slots,
      maxSlots: EGRESS_LIMIT,
      roomSlots,
      queueLength,
      activeEgresses: active,
    };
  })

  // Internal-only presence check (called by chat-webhook-service's poll-handler
  // at POLL_SUBMIT time - a graded, competitive submission needs to confirm the
  // student is actually in the live LiveKit room right now, not just enrolled).
  // getParticipant throws if the identity isn't currently in the room, which is
  // exactly the "not present" case, not a real error worth logging.
  .post('/api/room-presence', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room, identity } = body;
    if (!room || !identity) return { success: false, error: 'Missing room or identity' };
    try {
      await roomService.getParticipant(room, identity);
      return { success: true, present: true };
    } catch {
      return { success: true, present: false };
    }
  }, { body: t.Object({ room: t.String(), identity: t.String() }) })

  // Broadcast class_ending event to all participants in a room (via Redis pub/sub -> WS)
  .post('/api/broadcast-class-ending', async ({ body, headers, set }: any) => {
    const gate = assertInternalCaller(headers);
    if (!gate.ok) { set.status = gate.status; return { success: false, error: gate.error }; }

    const { room, delayMs, reason } = body;
    if (!room) return { success: false, error: 'Missing room' };

    await broadcastClassEnding(room, delayMs, reason);
    return { success: true };
  }, { body: t.Object({ room: t.String(), delayMs: t.Optional(t.Any()), reason: t.Optional(t.String()) }) })

  .get('/', () => ({ status: 'ok', service: 'recording-service', version: '3.0' }))
  .get('/health', () => ({ status: 'ok', service: 'recording-service', version: '3.0' }))
  .get('/recordings/session/:classId', getSessionRecording)
  .post('/recordings/metadata', saveRecordingMetadata);

app.listen({
  port: Number(port),
  hostname: '0.0.0.0',
}, () => {
  console.log(`\n[Recording Service v3.0] Booted at http://${app.server?.hostname}:${app.server?.port}`);
  console.log(`[Recording Service] Plan limit: ${EGRESS_LIMIT} concurrent egress slots\n`);
});
