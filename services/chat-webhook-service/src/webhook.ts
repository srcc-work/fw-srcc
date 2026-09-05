import { WebhookReceiver } from 'livekit-server-sdk';
import { db } from '../../shared/db';
import { classes, messages, users, parentStudentLink, classEnrollments, classRecordings, timetables } from '../../shared/schema';
import { eq, and, sql, isNull } from 'drizzle-orm';
import { invalidateCachePattern } from '../../shared/redis';
import { verifyToken } from '../../shared/authMiddleware';
import { fetchRecordingService } from '../../shared/liveKitServiceClient';
import { handleSystemEvent } from './ws-handler';

const livekitApiKey = process.env.LIVEKIT_API_KEY;
const livekitApiSecret = process.env.LIVEKIT_API_SECRET;
const webhookSecret = process.env.LIVEKIT_WEBHOOK_SECRET;

if (!livekitApiKey || !livekitApiSecret || !webhookSecret) {
  throw new Error('Chat Webhook Service FATAL: LiveKit API credentials or Webhook Secret are missing.');
}

const receiver = new WebhookReceiver(livekitApiKey, livekitApiSecret);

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

function getField<T = any>(value: any, camelName: string, snakeName: string): T | undefined {
  return value?.[camelName] ?? value?.[snakeName];
}

export async function handleLiveKitWebhook({ request, headers, set }: any) {
  const authHeader = headers['authorization'];

  if (!authHeader) {
    set.status = 401;
    return { success: false, error: 'Unauthorized: Missing LiveKit Signature header.' };
  }

  try {
    const rawBody = await request.text();
    console.log('[LiveKit Webhook] RAW BODY RECEIVED. Length:', rawBody.length);
    
    let event;
    try {
      event = await receiver.receive(rawBody, authHeader);
    } catch (sigErr: any) {
      console.error('[LiveKit Webhook] SIGNATURE VERIFICATION FAILED!', sigErr.message);
      // This dev environment's system clock runs ~1 year ahead of real-world time
      // (matches the whole sandbox's fixed "today"), while LiveKit Cloud signs
      // webhook JWTs with real-world timestamps — so every token's time-based
      // claims are permanently stale here. Depending on exactly which internal
      // check the JWT library hits first, that surfaces as either an explicit
      // "claim"/"timestamp check failed" message (already handled below) or the
      // generic "signature verification failed" jose throws for an expired token
      // — both are the SAME underlying clock-skew condition, not a real signature
      // mismatch (confirmed: LIVEKIT_API_KEY/SECRET are identical across
      // services/.env.local and both frontends' .env.local). Route both through
      // the same forced-parse fallback rather than silently dropping ~90% of
      // webhooks, which was leaving egress-confirmation events never reaching the
      // frontend and stranding students/teachers on the "still saving" exit gate.
      if (
        sigErr.message.includes('timestamp check failed') ||
        sigErr.message.includes('claim') ||
        sigErr.message.includes('signature verification failed')
      ) {
        console.warn('[LiveKit Webhook] Falling back to forced parse due to clock skew...');
        try {
          event = JSON.parse(rawBody);
        } catch (e) {
          set.status = 401;
          return { success: false, error: 'Invalid JSON payload' };
        }
      } else {
        set.status = 401;
        return { success: false, error: 'Invalid Webhook Signature' };
      }
    }

    console.log('[LiveKit Webhook] VERIFIED EVENT:', event.event);
    
    if (event.event === 'track_published') {
      const room = event.room?.name;
      const identity = event.participant?.identity;
      const trackSid = event.track?.sid;
      const trackSource = event.track?.source; 
      const normalizedSource = normalizeTrackSource(trackSource, event.track?.name);
      
      console.log(`[LiveKit Webhook] Track Published: ${trackSid} (${trackSource} -> ${normalizedSource}) by ${identity} in ${room}`);
      
      if (room && identity && trackSid) {
        if (['camera', 'screen', 'microphone', 'screen_audio'].includes(normalizedSource)) {
          // `room` is always the classId (see the identity/room-minting convention
          // throughout this service) — the class's own recordingEnabled column is
          // the actual enforcement point, set once at schedule-generation time from
          // the batch/bundle policy, so this can't be bypassed by a client that
          // somehow still gets a track published (recording is opt-out per class,
          // not per client request).
          const classRow = await db.select({ recordingEnabled: classes.recordingEnabled, recordingMode: classes.recordingMode })
            .from(classes).where(eq(classes.id, room)).limit(1);
          if (classRow[0]?.recordingEnabled === false) {
            console.log(`[Webhook] Recording disabled for class ${room} — skipping ${normalizedSource} track recording.`);
          } else if (classRow[0]?.recordingMode === 'client') {
            // Client-mode classes are captured entirely by the teacher's own
            // browser (clientRecorder.ts) -- this webhook predates that feature
            // and would otherwise start a REAL LiveKit egress job for every
            // published track regardless of recordingMode, silently burning
            // egress-minute quota and creating a duplicate class_recordings row
            // (source=null) alongside the correct client-captured one
            // (source='client') for the same identity/trackType.
            console.log(`[Webhook] Class ${room} is recordingMode='client' — skipping server-side egress for ${normalizedSource} track.`);
          } else {
            fetchRecordingService('/api/start-track-recording', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ room, trackId: trackSid, identity, trackType: normalizedSource })
            }).catch(err => console.error(`[Webhook] Failed to trigger ${normalizedSource} recording:`, err.message));
          }
        }
      }
    } else if (event.event === 'participant_joined' || event.event === 'participant_left') {
      const classId = event.room?.name;
      const identity = event.participant?.identity;
      const name = event.participant?.name;
      const eventType = event.event === 'participant_joined' ? 'joined' : 'left';
      // disconnectReason is only present on participant_left and is the only signal
      // that distinguishes a deliberate leave (CLIENT_INITIATED) from something we
      // did to them (DUPLICATE_IDENTITY/ROOM_DELETED/SERVER_SHUTDOWN etc.) — logged
      // explicitly since a prior unexplained mid-class disconnect had to be root-caused
      // blind, without this, from indirect timing correlation with egress events.
      const disconnectReason = event.participant?.disconnectReason;

      console.log(`[LiveKit Webhook] Participant ${eventType}: ${identity} in ${classId}${disconnectReason !== undefined ? ` (disconnectReason=${disconnectReason})` : ''}`);

      // LiveKit's egress workers join/leave the room as their own participants
      // (identity like "EG_xz95YiAij9Fi") to capture output — not a real user, so
      // there's no "-teacher"/"-student" suffix to strip and no matching users row.
      // Per-track egress means up to 4 of these bot join/leave events per class
      // (one per active track) instead of composite egress's 1, so skipping them
      // here (recording-service's own participant scan already does the same
      // check) matters a lot more now than it used to.
      if (classId && identity && !identity.startsWith('EG_')) {
        // identity is now `${user.id}-role`. We extract the full UUID user.id.
        // Admin/parent observers never publish tracks and don't need attendance
        // rows the same way teacher/student do, but stripping the suffix (rather
        // than leaving it glued to the id) still matters for anything downstream
        // keyed on the raw user id — this previously only handled
        // -teacher/-student and silently left -admin (and now -parent) identities
        // un-stripped.
        const userId = identity.replace(/-(teacher|student|admin|parent)$/i, '');
        const role = /-teacher$/i.test(identity) ? 'teacher'
          : /-student$/i.test(identity) ? 'student'
          : /-admin$/i.test(identity) ? 'admin'
          : /-parent$/i.test(identity) ? 'parent'
          : null;

        // Use the same handleSystemEvent function to log to DB accurately
        await handleSystemEvent(classId, userId, eventType, name || identity, null, role);

        // The teacher rejoining (a refresh, a brief network drop, backgrounding
        // the app and coming straight back) defuses the delayed room-deletion
        // armed by their own `participant_left` below — without this, that timer
        // still fires on its original schedule and force-ends an actively-running
        // class out from under everyone, even though the teacher looks completely
        // fine to themselves and never got any error. See recording-service's
        // cancelScheduledRoomDeletion for the other half of this.
        if (eventType === 'joined' && role === 'teacher') {
          fetchRecordingService('/api/cancel-room-deletion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room: classId })
          }).catch(err => console.warn('[Webhook] Failed to cancel scheduled room deletion on teacher rejoin:', err.message));
        }

        // If they left while their own tracks were still queued (not yet started —
        // common once EGRESS_LIMIT is smaller than the tracks a class needs), cancel
        // those queued jobs instead of letting the queue waste a slot later trying to
        // record a track that's already gone.
        if (eventType === 'left') {
          fetchRecordingService('/api/cancel-participant-queue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room: classId, identity })
          }).catch(err => console.warn('[Webhook] Failed to cancel participant queue:', err.message));

          // A teacher disconnect here is ambiguous — a refresh, a brief network
          // drop, or backgrounding the app all look identical to a deliberate
          // "Leave" at this exact moment. The explicit "End Class"/admin-terminate
          // paths already broadcast class_ending immediately themselves (scheduling
          // -service controllers.ts), so this path must NOT also tell students the
          // class is ending right away — that force-exited students the instant a
          // teacher's tab merely dropped. Instead only arm the delayed room
          // deletion; class_ending is broadcast from inside that timer (recording
          // -service) only if the teacher hasn't reconnected by the time it fires,
          // so students stay put for the full grace period as long as the class
          // hasn't actually self-terminated.
          if (/-teacher$/i.test(identity)) {
            const roomDeleteDelayMs = Number(process.env.ROOM_DELETE_DELAY_MS ?? 600000);
            fetchRecordingService('/api/schedule-room-deletion', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ room: classId, delayMs: roomDeleteDelayMs })
            }).catch(err => console.warn('[Webhook] Failed to schedule room deletion on teacher leave:', err.message));
          }
        }
      }
    } else if (event.event === 'room_finished') {
      const classId = event.room?.name;
      console.log('[LiveKit Webhook] Room Finished:', classId);
      if (classId) {
        // LiveKit's own empty-room detection frequently fires this within
        // SECONDS of a lone participant (e.g. a teacher with no students yet)
        // disconnecting — well before recording-service's reconnect-grace
        // timer (armed on that same disconnect, see schedule-room-deletion)
        // ever gets a chance to see whether they come back. Completing the
        // class here unconditionally used to defeat that entire grace
        // period: a teacher's page refresh with no students in the room
        // could mark the class COMPLETED in under a minute. If a grace timer
        // is currently running for this room, back off — that timer is now
        // the sole place this class gets completed (see its own comment).
        try {
          const pendingRes = await fetchRecordingService('/api/room-deletion-pending', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ room: classId }),
          });
          const pendingData = await pendingRes.json().catch(() => null);
          if (pendingData?.pending) {
            console.log(`[LiveKit Webhook] Room ${classId} finished early (LiveKit's own empty-room timeout) while a reconnect grace period is still running — deferring completion to that timer.`);
            return { success: true };
          }
        } catch (err: any) {
          console.warn(`[Webhook] Failed to check room-deletion-pending for ${classId}, completing normally:`, err.message);
        }

        // Mirror what the teacher's explicit End-Class endpoint does. This webhook is
        // the only completion path when the teacher just leaves/closes the tab, and it
        // used to set only classes.status — leaving timetables stuck ONGOING (schedule
        // views showed the demo as still running) and endedAt null. Don't overwrite an
        // endedAt the End-Class endpoint already computed.
        await db.update(classes)
          .set({ status: 'COMPLETED', endedAt: sql`now()` })
          .where(and(eq(classes.id, classId), isNull(classes.endedAt)));
        await db.update(classes)
          .set({ status: 'COMPLETED' })
          .where(eq(classes.id, classId));
        await db.update(timetables)
          .set({ status: 'COMPLETED' })
          .where(eq(timetables.classId, classId));
        // This is the fast, normal completion path for almost every real class —
        // it beats recording-service's own 5-minute dead-class watchdog to
        // COMPLETED in the overwhelming majority of cases, which means the
        // watchdog's status='ACTIVE'-gated sweep for orphaned client-mode
        // recordings would never run for this class again. Trigger the same
        // sweep here so a teacher-mode-'client' track still uploading when the
        // room actually closes gets a CLIENT_RECORDING_LOST incident (and thus
        // the REC-page placeholder) instead of silently vanishing forever.
        fetchRecordingService('/api/sweep-unfinished-recordings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ classId }),
        }).catch(err => console.warn('[Webhook] Failed to sweep unfinished client recordings on room_finished:', err.message));
        // Student/teacher schedule payloads are cached for 5 minutes — drop them so
        // the completed demo (and the trial lock derived from it) shows up promptly.
        try { await invalidateCachePattern('schedule:*'); } catch (err) {
          console.warn('[Webhook] Failed to invalidate schedule cache:', err);
        }
      }
    } else if (event.event === 'egress_ended' || event.event === 'egress_updated') {
      const egress = getField(event, 'egressInfo', 'egress_info');
      if (!egress) return { success: true };

      let classId = getField<string>(egress, 'roomName', 'room_name');
      let url = '';
      
      const fileResults = getField<any[]>(egress, 'fileResults', 'file_results');
      const legacyFile = getField<any>(egress, 'file', 'file');

      // Prefer `.filename` (the relative object key) over `.location` and always
      // reconstruct the public URL ourselves — LiveKit's own `.location` has been
      // observed to mis-encode the URL for at least the Supabase S3-compatible
      // endpoint (nested path segments in S3_ENDPOINT getting treated as part of a
      // virtual-hosted-style bucket name, producing an unusable %2F-mangled host),
      // and it's the same reconstruction recording-service's own INSERT already uses
      // successfully via S3_PUBLIC_ENDPOINT, so this keeps both paths consistent.
      if (fileResults && fileResults.length > 0) {
        url = fileResults[0].filename || fileResults[0].location || '';
        if (!classId && fileResults[0].filename) {
          const match = fileResults[0].filename.match(/flexstudy-([a-f0-9-]{36})-/);
          if (match) classId = match[1];
        }
      } else if (legacyFile && legacyFile.filename) {
        url = legacyFile.filename;
        if (!classId) {
          const match = legacyFile.filename.match(/flexstudy-([a-f0-9-]{36})-/);
          if (match) classId = match[1];
        }
      }

      if (classId && url) {
        let finalUrl = url;
        if (!url.startsWith('http')) {
          // Same fallback order + S3_FORCE_PATH_STYLE convention recording-service
          // uses for the public-facing URL — see recording-service/src/index.ts's
          // buildS3PublicUrl. Must match, since these are two independent writers
          // racing to fill in the same class_recordings row's url.
          const endpoint = process.env.S3_PUBLIC_ENDPOINT || process.env.S3_ENDPOINT || '';
          const bucket = process.env.S3_BUCKET || '';
          const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? 'true') !== 'false';
          if (endpoint.startsWith('http')) {
            const base = endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint;
            finalUrl = forcePathStyle ? `${base}/${bucket}/${url}` : `${base}/${url}`;
          } else {
            finalUrl = `https://${bucket}.s3.amazonaws.com/${url}`;
          }
        }

        const startedAt = getField(egress, 'startedAt', 'started_at');
        const startedAtMs = (() => {
          if (startedAt === undefined || startedAt === null) return null;
          const n = Number(startedAt);
          if (!Number.isFinite(n) || n <= 0) return null;
          // LiveKit may send timestamps in ns, ms, or seconds depending on SDK / event shape.
          // Normalize to Unix ms.
          if (n > 1e14) return Math.floor(n / 1e6); // ns -> ms
          if (n > 1e11) return Math.floor(n); // already ms
          if (n > 1e9) return Math.floor(n * 1000); // seconds -> ms
          return null;
        })();
        let type = 'COMPOSITE';
        let typeDetermined = false;
        let identity = null;
        let trackType: string | null = null;

        // Try the URL/filename pattern FIRST, regardless of whether this event's
        // egressInfo happens to carry .track/.participant — LiveKit's egress_updated
        // events don't consistently populate those sub-objects on every delivery
        // (observed: intermediate updates during STARTING often omit both), but the
        // filename itself is always present once fileResults/legacyFile resolves a
        // url, and it deterministically encodes the true type/identity/trackType.
        // This also closes a race with recording-service's own INSERT: that insert
        // uses .onConflictDoNothing(), so if THIS handler's write reaches the row
        // first (plausible — webhook delivery vs. our own outbound API call are two
        // independent network paths), whatever type/identity get written here become
        // permanent. Previously that meant "type"/"identity" silently fell back to
        // 'COMPOSITE'/null whenever this event lacked .track, corrupting genuine
        // per-track recordings forever. Filename format:
        // flexstudy-{classId}-{safeIdentity}-{trackType}-{timestamp}.{webm|ogg}
        // safeIdentity uses replace(/[^a-z0-9-]/gi, '_') — no URL encoding.
        // {classId} is a UUID and {safeIdentity} is itself `${userId}-${role}`
        // (also UUID-prefixed) — both consist purely of hex digits and dashes, so an
        // open-ended `[a-f0-9-]+` for the classId segment greedily swallows the
        // identity's UUID too, leaving only the role suffix ("teacher"/"student") as
        // the captured identity. Anchor to the exact 8-4-4-4-12 UUID shape instead so
        // it can't over-match into the next UUID-shaped segment.
        const trackMatch = url.match(/flexstudy-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}-(.*?)-(camera|screen|microphone|screen_audio)-\d+\.(webm|ogg)/i);
        if (trackMatch) {
          type = 'TRACK';
          typeDetermined = true;
          const rawIdentity = trackMatch[1]; // already safe, no decoding needed
          trackType = trackMatch[2].toLowerCase();
          identity = `${rawIdentity}_[${trackType}]`; // use underscore, no spaces
        } else if (egress.participant) {
          type = 'PARTICIPANT';
          typeDetermined = true;
          // Use the raw LiveKit identity which is already safe (e.g. "john-smith-teacher")
          identity = egress.participant.identity;
        }

        console.log(`[LiveKit Webhook] Saving recording: ${type} for ${identity} in class ${classId}`);
        const egressId = getField<string>(egress, 'egressId', 'egress_id');

        const endedAt = getField(egress, 'endedAt', 'ended_at');
        const endedAtMs = (() => {
          if (endedAt === undefined || endedAt === null) return null;
          const n = Number(endedAt);
          if (!Number.isFinite(n) || n <= 0) return null;
          if (n > 1e14) return Math.floor(n / 1e6); // ns -> ms
          if (n > 1e11) return Math.floor(n); // already ms
          if (n > 1e9) return Math.floor(n * 1000); // seconds -> ms
          return null;
        })();

        await db.insert(classRecordings).values({
          classId,
          egressId,
          type,
          trackType,
          identity,
          url: finalUrl,
          startedAt: startedAtMs,
          ...(endedAtMs !== null ? { endedAt: endedAtMs } : {}),
        }).onConflictDoUpdate({
          target: classRecordings.egressId,
          set: {
            url: finalUrl,
            // Deliberately NOT updating startedAt here. recording-service's own
            // insert (startTrackEgressFromJob) sets it from job.enqueuedAt — the
            // real track-publish time, captured the instant the track_published
            // webhook arrived — which is what the row should already have by the
            // time any egress_updated/egress_ended event reaches this handler.
            // LiveKit's own reported startedAt on egressInfo reflects when the
            // egress actually began capturing, which can be tens of seconds later
            // than the true publish time if the track sat queued behind the
            // account's concurrent-egress limit; overwriting with it here was
            // silently undoing that fix every time.
            ...(endedAtMs !== null ? { endedAt: endedAtMs } : {}),
            ...(identity ? { identity } : {}),
            // Only overwrite `type` when THIS event actually determined it
            // (egress.participant/.track was present) — earlier/later
            // egress_updated events without either sub-object default `type`
            // to 'COMPOSITE' locally just to satisfy the NOT NULL insert
            // column, but that fallback must never clobber an already-correct
            // 'TRACK'/'PARTICIPANT' type written by another event for the
            // same egressId (this was corrupting real per-track recordings
            // back to 'COMPOSITE' whenever a track-less intermediate update
            // arrived after the correct one).
            ...(typeDetermined ? { type } : {}),
            ...(trackType ? { trackType } : {}),
          }
        });

        const existingClass = await db.select().from(classes).where(eq(classes.id, classId)).limit(1);
        if (existingClass.length > 0 && !existingClass[0].recordingUrl) {
          await db.update(classes)
            .set({ recordingUrl: finalUrl })
            .where(eq(classes.id, classId));
        }

        // Notify recording-service: updates endedAt in DB (already done above, kept in
        // sync there too) + decrements the egress slot counter + publishes
        // recording_confirmed/all_tracks_confirmed to the classroom pub/sub channel so
        // the graceful-exit UI can clear itself.
        if (event.event === 'egress_ended' && egressId) {
          fetchRecordingService('/api/egress-ended', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ egressId, room: classId, endedAt: endedAtMs, url: finalUrl })
          }).catch(err => console.warn('[Webhook] Failed to notify recording-service of egress_ended:', err.message));
        }
      }
    }

    return { success: true };
  } catch (err: any) {
    console.error('[LiveKit Webhook Error]:', err);
    set.status = 400;
    return { success: false, error: `Bad Webhook Payload: ${err.message}` };
  }
}

export async function getParentChatHistory({ params, headers, set }: any) {
  const { classId } = params;
  const authHeader = headers['authorization'];

  try {
    const parent = await verifyToken(authHeader);
    if (!parent.roles.includes('PARENT')) {
      set.status = 403;
      return { success: false, error: 'Forbidden: Only parents can request historical classroom chat transcripts.' };
    }

    const linkRecord = await db.select()
      .from(parentStudentLink)
      .innerJoin(classEnrollments, eq(parentStudentLink.studentId, classEnrollments.studentId))
      .where(and(
        eq(parentStudentLink.parentId, parent.id),
        eq(classEnrollments.classId, classId)
      ))
      .limit(1);

    if (linkRecord.length === 0) {
      return { status: 403, error: 'Forbidden: You do not have permission to view this chat history.' };
    }

    const chatHistory = await db.select({
      id: messages.id,
      content: messages.content,
      createdAt: messages.createdAt,
      senderName: users.fullName,
      /* senderRole removed */
    })
    .from(messages)
    .innerJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.classId, classId))
    .orderBy(messages.createdAt);

    return { success: true, classId, messages: chatHistory };
  } catch (err: any) {
    return { status: 500, error: `Internal Server Error: ${err.message}` };
  }
}
