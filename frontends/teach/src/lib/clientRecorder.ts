// Client-side recording engine - used only when a class's recordingMode is
// 'client' instead of 'livekit' (see services/shared/schema.ts). The teacher's
// browser captures every participant's tracks (its own + every subscribed
// remote track) via MediaRecorder and multipart-uploads each one straight to
// S3 through services/recording-service's /api/client-recording/* endpoints,
// producing classRecordings rows identical in shape to what LiveKit's own
// egress path writes - see recording-service/src/index.ts's
// startTrackEgressFromJob for the server-side twin this mirrors.
//
// RECORDING itself is never gated or queued: the moment a track is enqueued
// (and the recorder is armed), its own MediaRecorder starts immediately and
// unconditionally, buffering into local memory. This used to be gated behind
// a fixed LOCAL_SLOT_LIMIT + a track-type PRIORITY table (mirroring
// recording-service's own server-side egress-slot queue) - but unlike the
// server's LiveKit Cloud egress slots (a real, shared, external resource),
// there is no equivalent external constraint on a single browser tab just
// starting a MediaRecorder against a track it already has a live handle to.
// The old design meant: once LOCAL_SLOT_LIMIT jobs were claimed (trivially
// reached with 2 participants each publishing camera+mic), every lower-
// priority track - a 3rd+ participant, or screen-share, which sat lowest in
// the priority table - got ZERO seconds of that track recorded for the
// ENTIRE class, silently, with no error/incident logged, since a queued job
// never even calls /init. Confirmed live: with a class already at the
// 4-slot ceiling, screen-share sat queued indefinitely and never recorded a
// single byte until slots happened to free up (a participant leaving).
//
// Only the actual S3 UPLOAD (the network PUT, not the local capture) is
// concurrency-limited now, via a small FCFS (first-come-first-served) queue
// - genuinely a shared, bandwidth-bound resource worth capping, unlike
// recording. A slow/queued upload just means that track's buffered bytes
// sit in memory a little longer before their first flush; nothing is ever
// silently un-recorded because of it.
//
// Uploads (part PUTs, segment /complete) retry forever with capped backoff
// rather than giving up after N attempts - a class's only copy of a segment
// lives in this tab's memory/S3 multipart state until /complete lands, so
// abandoning it after a network blip would permanently lose real footage for
// no reason. The only thing that stops a retry loop is this.destroyed (tab/
// session actually ending).

// "economy" is a single combined job (not per-participant): the screenshare
// video track plus a pre-mixed audio track (teacher + every subscribed
// student mic, mixed client-side via economyAudioMixer.ts) fed into ONE
// MediaStream/MediaRecorder - see Job.getExtraAudioTrack and armRecorder.
export type TrackType = "camera" | "microphone" | "screen" | "screen_audio" | "economy";
export type JobStatus = "queued" | "recording" | "uploading" | "confirmed" | "failed";

export interface RecorderProgress {
  identity: string;
  trackType: TrackType;
  status: JobStatus;
}

// Caps concurrent in-flight S3 part uploads (network PUTs) across all
// tracks, FCFS - the oldest-queued upload goes first, no track type is ever
// favored over another. Recording itself (MediaRecorder capture into local
// memory) is NOT gated by this; see the module comment above.
const UPLOAD_CONCURRENCY_LIMIT = 4;
// Timeslice for MediaRecorder.start() - bounds both how many S3 parts a long
// class accumulates and how much video is lost if the tab dies mid-chunk.
const CHUNK_MS = 10_000;
// Quick per-request retry (a single flaky fetch) before escalating to the
// heavier "the multipart upload itself might be dead, get a fresh one"
// retry-forever path in handlePartFailure/initSegment.
const UPLOAD_MAX_RETRIES = 3;
const PART_UPLOAD_TIMEOUT_MS = 120_000;
// S3 multipart requires every part EXCEPT the last to be >= 5 MiB - a single
// 10s MediaRecorder chunk almost never clears that (10s of Opus audio at a
// typical bitrate is under 200KB; even webcam video at a modest bitrate often
// doesn't reach 5MB per 10s either), so uploading each raw chunk as its own
// part would make CompleteMultipartUpload fail on any track with 2+ parts -
// confirmed via a real concurrency stress test where every multi-chunk job
// failed with exactly this S3 error. Chunks are buffered here and only
// flushed to S3 as a part once the buffer crosses this threshold (with a
// safety margin over S3's exact 5,242,880-byte minimum); the final leftover
// buffer at track-end is exempt from the minimum since it's always the last
// part. MediaRecorder's own CHUNK_MS timeslice still bounds the crash-loss
// window at the browser level - this only changes how those chunks get
// batched into S3 parts.
const MIN_PART_BYTES = 5.5 * 1024 * 1024;
// A track's upload is retried forever, never abandoned after N attempts -
// see the module comment. Backoff is capped so a dead connection doesn't
// hammer the API; segment IDs come from a fresh /init on every retry (server
// computes segmentIndex via its own COUNT-query per identity+trackType), so
// re-init after a failure can never collide with a segment that already
// landed.
const RETRY_BACKOFF_BASE_MS = 1_000;
const RETRY_BACKOFF_MAX_MS = 30_000;
// Recording is never held back by the upload queue (see module comment), so
// if uploads chronically fall behind capture (many tracks, thin network) the
// total bytes sitting buffered-but-not-yet-uploaded (per-job pendingBytes +
// whatever's queued for upload) can climb. Individual job buffers are
// already bounded (MIN_PART_BYTES / MAX_BUFFER_MS force a flush well before
// either gets large), and nothing here ever drops a byte to relieve
// pressure - this threshold is purely an observability trip-wire: log once
// when total buffered bytes cross it, so a genuinely pathological
// class (many participants, bad network) is visible in the console instead
// of silently ballooning memory with no signal until the tab struggles.
const BUFFERED_BYTES_WARN_THRESHOLD = 150 * 1024 * 1024;
// Emergency circuit breaker, well above the warn threshold above. Recording
// is never held back by uploads, so a network bad enough for long enough (or
// enough concurrent participants) can in principle grow buffered bytes
// without bound - letting that reach an actual browser OOM would crash the
// tab and lose EVERY track's remaining recording, not just the one causing
// the backlog. This is the last resort: past this ceiling, sacrifice exactly
// the one segment currently buffering for whichever job's chunk just tipped
// the total over it (abort its upload target, start a genuinely fresh
// self-contained segment - same "must be a real new MediaRecorder session"
// requirement as rotateSegment, see that function's comment for why) rather
// than risk losing everything. Deliberately kept high - this should
// essentially never trip in a real class; it exists so "never drop data"
// doesn't become "let the tab die and drop ALL of it instead."
const BUFFERED_BYTES_HARD_LIMIT = 500 * 1024 * 1024;
// Bounds how long a low-bitrate track (audio especially - 10s of Opus is
// commonly under 200KB, so a mic track can go the ENTIRE class without ever
// crossing MIN_PART_BYTES) can sit buffered client-side with nothing durably
// uploaded. Can't just force-flush early at this deadline - a part below
// S3's real 5MB floor still fails CompleteMultipartUpload, the same bug
// MIN_PART_BYTES exists to avoid. Instead, if this much time passes without
// crossing the byte threshold, close out the CURRENT segment right now (its
// buffered bytes become that segment's final part - exempt from the
// minimum, always safe) and immediately start a fresh segment, exactly like
// a republish already does. Bounds real crash-loss to this ceiling for every
// track type, not just high-bitrate video, at the cost of one extra
// /init+/complete round trip per rotation (cheap, infrequent - only kicks in
// for tracks that would otherwise take much longer than this to reach
// MIN_PART_BYTES naturally).
const MAX_BUFFER_MS = 90_000;
// A segment that lives less than this before the track ends (rapid
// camera/mic toggle) routinely produces a MediaRecorder blob with no
// complete keyframe/cluster - confirmed in prod: two real ~2.8-2.9s segments
// uploaded to S3 successfully (real ETag, real 206 on read) but every
// browser reported MediaError code 4 (SRC_NOT_SUPPORTED) on playback, and
// the REC page had no way to tell "uploaded but undecodable" apart from a
// genuine track, so it just showed a permanently broken tile. Below this
// threshold, finalizeJob drops the segment instead of completing it - same
// abandon-and-let-the-sweep-pick-it-up path retry-exhaustion already uses,
// so it surfaces as a normal CLIENT_RECORDING_LOST placeholder instead of a
// broken video element. Set well above the observed ~2.9s failure with
// margin, but small enough that a real multi-second camera-off blip still
// gets treated as a genuine (if short) segment rather than silently eaten.
const MIN_SEGMENT_MS = 4_000;
// Encoder-stall watchdog interval - independent of anything upload-related,
// just a periodic check that every 'recording' job's MediaRecorder is still
// actually producing chunks. A stalled encoder (track died silently, browser
// throttled a backgrounded tab, whatever) would otherwise sit producing
// nothing for the rest of the class with zero signal.
const STALL_CHECK_MS = 500;
// #9 Adaptive local bitrate - video-only (camera/screen); audio is never
// adapted. Signal is upload THROUGHPUT (bytes/sec actually achieved on
// recent successful part PUTs), not the LiveKit call's own bandwidth
// adaptation (a separate, unrelated system) - this is purely about whether
// this tab's uplink can keep pace with what it's encoding, which matters
// here because uploads are never allowed to gate recording (module
// comment); a sustained gap just means buffered-but-unsent bytes climb
// toward BUFFERED_BYTES_HARD_LIMIT. Stepping down trades quality for a
// better chance of the upload actually keeping up.
// Screen content (slides/text/code) needs far more bits-per-pixel than a
// talking-head webcam to stay legible, and - see MAX_RECORDED_HEIGHT_SCREEN
// below - is also recorded at a much larger frame size, which alone would
// make a shared 2.5Mbps default look badly under-bitrated on screen/economy
// jobs even though it was fine for camera.
const CAMERA_DEFAULT_VIDEO_BITRATE_BPS = 2_500_000;
const SCREEN_DEFAULT_VIDEO_BITRATE_BPS = 4_500_000;
const MIN_VIDEO_BITRATE_BPS = 400_000;
function defaultBitrateFor(trackType: TrackType): number {
  return trackType === "camera" ? CAMERA_DEFAULT_VIDEO_BITRATE_BPS : SCREEN_DEFAULT_VIDEO_BITRATE_BPS;
}
const BITRATE_STEP_DOWN_FACTOR = 0.6;
const BITRATE_STEP_UP_FACTOR = 1.4;
// Applying a new bitrate requires a real MediaRecorder restart (rotateSegment)
// - this cooldown keeps a single noisy network blip from thrashing segments;
// same order of magnitude as MAX_BUFFER_MS's own rotation cadence, kept
// separate per that constant's own note in the module comment.
const BITRATE_ADAPT_COOLDOWN_MS = 45_000;
// Rolling window of recent per-part throughput samples a job needs before
// the adapter trusts the average enough to act - one or two parts is too
// noisy (a single slow part could be a fluke, not a trend).
const THROUGHPUT_SAMPLE_WINDOW = 4;
// General resolution ceiling for every client-side video recording,
// regardless of connection quality - storage/bandwidth cost scales with
// pixels far more than with perceived quality for a tutoring-class
// recording (a talking-head webcam or a shared screen doesn't need source
// resolution to be legible on replay). Applied via track.applyConstraints()
// in armRecorder, only when the live track's current height exceeds it - a
// track already below this is left alone rather than upscaled or re-
// constrained for no reason.
const MAX_RECORDED_HEIGHT_CAMERA = 480;
// Screen/economy jobs used to share the camera's 480p ceiling - badly
// under-legible for shared text/slides/code, which is exactly the "bitrate
// looks very bad" symptom: the encoder was spending 2.5Mbps on a needlessly
// small frame instead of a genuinely low bitrate. A shared screen benefits
// from real resolution far more than a webcam does.
const MAX_RECORDED_HEIGHT_SCREEN = 1080;
// Save-mode resolution ceiling, engaged the instant setSaveMode(true) fires
// (LiveKit's own ConnectionQuality signal going Poor/Lost - see
// TeacherClassroom.tsx's ConnectionQualityChanged handler) rather than
// waiting for the slower throughput-sample-based adapter below to notice.
// This is the "go directly into save mode" path - immediate, not stepped.
const SAVE_MODE_HEIGHT_CAMERA = 270;
const SAVE_MODE_HEIGHT_SCREEN = 480;
function maxHeightFor(trackType: TrackType, saveMode: boolean): number {
  const isCamera = trackType === "camera";
  if (saveMode) return isCamera ? SAVE_MODE_HEIGHT_CAMERA : SAVE_MODE_HEIGHT_SCREEN;
  return isCamera ? MAX_RECORDED_HEIGHT_CAMERA : MAX_RECORDED_HEIGHT_SCREEN;
}

interface Job {
  classId: string;
  identity: string;
  trackType: TrackType;
  // Resolved lazily at record-start time (startJob), not captured by value at
  // enqueue() time - see enqueue()'s own comment for why. A closure rather
  // than a stored reference because whatever LiveKit processor is attached to
  // the track (Krisp today, background blur/audio-graph in future addons)
  // may still be mid-setup when enqueue() is called; reading pub.track.
  // mediaStreamTrack lazily, once the job actually starts recording, lets
  // that async setup win the race in the common case instead of freezing
  // whatever pre-processor/raw track happened to exist the instant the track
  // published.
  getTrack: () => MediaStreamTrack | undefined;
  // 'economy' jobs only - resolved lazily at (re)arm time, same reasoning as
  // getTrack above: reads whatever the mixer's output track currently is
  // (its identity is actually stable across the job's lifetime, but reading
  // it fresh here costs nothing and keeps the two symmetric). undefined for
  // every other trackType.
  getExtraAudioTrack?: () => MediaStreamTrack | undefined;
  enqueuedAt: number;
  status: JobStatus;
  // Set once startJob's /init call has returned.
  uploadId?: string;
  key?: string;
  recordingId?: string;
  recorder?: MediaRecorder;
  parts: { partNumber: number; etag: string }[];
  nextPartNumber: number;
  pendingBlobs: Blob[];
  pendingBytes: number;
  retryCount: number;
  // Wall-clock time the current buffer window started (reset on every
  // flush, whether size-triggered or MAX_BUFFER_MS-triggered rotation).
  bufferStartedAt: number;
  // Wall-clock time the CURRENT server-side segment (the /init that's still
  // open) actually started recording - reset alongside every fresh /init,
  // including rotateSegment's and handlePartFailure's reinit, so
  // finalizeJob's MIN_SEGMENT_MS check always measures the segment that's
  // actually about to be completed, not the job's total lifetime.
  recordingStartedAt: number;
  // Wall-clock time of the most recent MediaRecorder.ondataavailable - reset
  // alongside recordingStartedAt on every (re)start. The stall watchdog
  // compares against this, not recordingStartedAt, so a track that stalls
  // mid-segment (after producing some good chunks) is still caught, not just
  // one that stalls from the very first chunk.
  lastDataAt: number;
  // Guards against finalizeJob being entered twice concurrently for the same
  // job - see that function's own comment for the real-world sequence this
  // prevents (confirmed via a real 2-browser repro: a remote participant's
  // TrackUnsubscribed-triggered finalize racing the teacher's own
  // finalizeAll() on End Class, both hitting /complete for the same
  // recordingId within milliseconds of each other).
  finalizing: boolean;
  // Guards against rotateSegment being entered twice concurrently for the
  // same job - it stops the in-flight recorder and awaits its final
  // 'dataavailable' before flushing, and that final chunk lands via the
  // normal bufferChunk path, whose own MAX_BUFFER_MS check still reads a
  // stale bufferStartedAt at that point (not yet reset - the reset only
  // happens once flushBuffer actually runs). Also covers the stall watchdog
  // triggering a rotation that's already in flight from MAX_BUFFER_MS, or
  // vice versa - without this guard either combination double-runs the same
  // stop()/flush()/complete()/init() sequence concurrently.
  rotating: boolean;
  // #9 adaptive bitrate - undefined for audio job types (never adapted).
  // Applied via armRecorder's MediaRecorder options; changing it requires a
  // real restart, so a change only takes effect on the NEXT rotateSegment.
  currentVideoBitrateBps?: number;
  // Rolling recent-part throughput samples (bytes/sec), oldest first, capped
  // at THROUGHPUT_SAMPLE_WINDOW - see checkBitrateAdaptation.
  uploadThroughputSamples: number[];
  lastBitrateAdaptAt: number;
  // Set by setSaveMode() in direct response to LiveKit's own ConnectionQuality
  // signal (not the throughput adapter) - undefined for audio jobs, same gate
  // as currentVideoBitrateBps. While true, armRecorder constrains this job's
  // track to its save-mode height ceiling instead of its general one - see maxHeightFor.
  saveMode?: boolean;
}

function pickMimeType(trackType: TrackType): string {
  const isAudio = trackType === "microphone" || trackType === "screen_audio";
  const candidates = isAudio
    ? ["audio/webm;codecs=opus", "audio/webm"]
    : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) return c;
  }
  return isAudio ? "audio/webm" : "video/webm";
}

// Constrains a live video track's delivered frame height before MediaRecorder
// attaches to it - Chromium honors this on both local and (already-decoded)
// remote tracks by downscaling frames handed to consumers; Firefox/Safari
// support is inconsistent, same "best-effort, feature-detected" posture as
// this file's other browser-specific paths (see pickMimeType). A rejected
// applyConstraints() just means this job records at the source resolution
// instead of the cap - never fatal to recording itself.
async function capTrackHeight(track: MediaStreamTrack, targetHeight: number): Promise<void> {
  const settings = track.getSettings();
  if (settings.height !== undefined && settings.height <= targetHeight) return;
  try {
    await track.applyConstraints({ height: { max: targetHeight } });
  } catch (err) {
    console.warn(`[ClientRecorder] applyConstraints(height<=${targetHeight}) rejected, recording at source resolution:`, err);
  }
}

async function withRetry<T>(fn: () => Promise<T>, retries = UPLOAD_MAX_RETRIES): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries - 1) await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
  throw lastErr;
}

// fetch() has no built-in timeout - a hung TCP connection would otherwise
// stall a retry loop indefinitely instead of backing off and trying again.
async function fetchJson(url: string, init: RequestInit, timeoutMs = 20_000): Promise<any> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export class ClientRecorder {
  private classId: string;
  private apiBase: string;
  private getAuthToken: () => string | undefined;
  // Every enqueued (and armed) track lives here from the instant it starts
  // recording - there is no separate "not yet recording" queue anymore; see
  // the module comment for why recording itself is never gated.
  private active: Job[] = [];
  // FCFS upload queue: buffered blobs waiting for a free upload slot. Purely
  // a network-concurrency throttle - recording is unaffected by its depth.
  private uploadQueue: { job: Job; blob: Blob; resolve: () => void; reject: (err: unknown) => void }[] = [];
  private inFlightUploads = 0;
  // One-shot log guard for BUFFERED_BYTES_WARN_THRESHOLD - see that
  // constant's comment. Reset once usage drops back under the threshold so a
  // second genuine spike still gets its own warning.
  private bufferedBytesWarned = false;
  private stallCheckHandle: ReturnType<typeof setInterval> | null = null;
  private onProgress?: (progress: RecorderProgress[]) => void;
  // Optional per-segment audio-stats source (micAudioGraph.ts's analyser tap)
  // -- queried at /complete time so each completed segment's stats reflect
  // that segment's own window, not the whole job's running average. Only
  // meaningful for the identity/trackType the caller has a live graph for;
  // returning null/undefined for anything else (video tracks, no graph
  // attached) is expected and just omits the field from /complete.
  private getAudioStats?: (identity: string, trackType: string) => { avgRms: number; silenceRatioPct: number } | null | undefined;
  // Surfaces recorder-internal failures into the same client_diagnostics
  // pipeline every other classroom event reports through (see
  // TeacherClassroom.tsx's wiring) -- specifically permanent job abandonment
  // and transient getTrack() misses that self-heal, so a real incident like
  // "camera silently stopped recording for the rest of the class" shows up
  // immediately instead of only being discoverable after the fact via a
  // direct classRecordings/recording_incidents DB query.
  private onDiagnostic?: (eventType: string, severity: "info" | "warning" | "error", message: string, metadata?: Record<string, any>) => void;
  private destroyed = false;
  // Same opt-in model as LiveKit mode's own /api/start-recording gate -
  // recording does NOT auto-start just because tracks exist. enqueue() is a
  // no-op until the teacher explicitly hits Record (arm()), which also
  // replays every currently-live track the caller reports via arm()'s own
  // scan, matching /api/start-recording's "scan currently-published tracks"
  // behavior for late-publishing/already-live tracks.
  private armed = false;

  constructor(opts: {
    classId: string;
    apiBase: string;
    getAuthToken: () => string | undefined;
    onProgress?: (progress: RecorderProgress[]) => void;
    getAudioStats?: (identity: string, trackType: string) => { avgRms: number; silenceRatioPct: number } | null | undefined;
    onDiagnostic?: (eventType: string, severity: "info" | "warning" | "error", message: string, metadata?: Record<string, any>) => void;
  }) {
    this.classId = opts.classId;
    this.apiBase = opts.apiBase;
    this.getAuthToken = opts.getAuthToken;
    this.onProgress = opts.onProgress;
    this.getAudioStats = opts.getAudioStats;
    this.onDiagnostic = opts.onDiagnostic;
    this.stallCheckHandle = setInterval(() => {
      this.checkStalls();
      this.checkBitrateAdaptation();
    }, STALL_CHECK_MS);
  }

  private authHeaders(): Record<string, string> {
    const token = this.getAuthToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }

  private emitProgress() {
    if (!this.onProgress) return;
    const rows: RecorderProgress[] = this.active.map((j) => ({ identity: j.identity, trackType: j.trackType, status: j.status }));
    this.onProgress(rows);
  }

  /** Turns recording on for this session - same one-way switch as the LiveKit path's Record button. */
  arm() {
    this.armed = true;
  }

  isArmed(): boolean {
    return this.armed;
  }

  /**
   * Called by TeacherClassroom.tsx's own ConnectionQualityChanged handler on
   * every genuine Poor/Lost <-> Good/Excellent transition for a given
   * identity (same signal client_diagnostics' CONNECTION_QUALITY_POOR/
   * RECOVERED events already report). This is the "go directly into save
   * mode" path: unlike checkBitrateAdaptation's throughput-based adapter
   * (which needs THROUGHPUT_SAMPLE_WINDOW real upload samples and respects
   * BITRATE_ADAPT_COOLDOWN_MS before it'll act), entering save mode forces
   * every one of this identity's video jobs straight to MIN_VIDEO_BITRATE_BPS
   * and its save-mode height ceiling immediately - the whole point is not
   * waiting for the slower signal to catch up once LiveKit itself has
   * already reported real trouble. Recovery is deliberately NOT the mirror
   * of that: only the resolution cap lifts immediately back to the job's
   * general height ceiling (see maxHeightFor); bitrate is left for
   * checkBitrateAdaptation's existing gradual step-up (fresh throughput
   * samples after this reset) rather than jumping straight back to the
   * default the instant quality recovers, which risked immediately
   * re-triggering the same problem on a still-marginal connection.
   */
  setSaveMode(identity: string, enabled: boolean) {
    for (const job of this.active) {
      if (job.identity !== identity || job.currentVideoBitrateBps === undefined) continue;
      if (enabled && !job.saveMode) {
        job.saveMode = true;
        job.currentVideoBitrateBps = MIN_VIDEO_BITRATE_BPS;
        job.lastBitrateAdaptAt = Date.now();
        job.uploadThroughputSamples = [];
        this.rotateSegment(job).catch((err) => {
          console.error(`[ClientRecorder] Save-mode restart failed for ${job.identity}/${job.trackType}:`, err);
        });
      } else if (!enabled && job.saveMode) {
        job.saveMode = false;
        job.uploadThroughputSamples = [];
        const track = job.getTrack();
        if (track) capTrackHeight(track, maxHeightFor(job.trackType, false)).catch(() => {});
      }
    }
  }

  /**
   * Call the moment a track (local publish or remote TrackSubscribed)
   * becomes available. Recording starts immediately and unconditionally -
   * see the module comment for why this is never slot-gated. Takes a
   * closure rather than the MediaStreamTrack itself - livekit-client's
   * LocalTrack.mediaStreamTrack getter is dynamic
   * (processor?.processedTrack ?? _mediaStreamTrack): resolving it lazily at
   * record-start time, instead of freezing whatever value existed the
   * instant the track published, is what lets an in-flight setProcessor()
   * (Krisp today, future addons) actually get captured instead of silently
   * recording the raw pre-processor track underneath a processed live call.
   */
  enqueue(
    identity: string,
    trackType: TrackType,
    getTrack: () => MediaStreamTrack | undefined,
    getExtraAudioTrack?: () => MediaStreamTrack | undefined,
  ) {
    if (this.destroyed || !this.armed) return;
    // Dedup: a rejoin/republish of a track already recording is a no-op here
    // - the real "new segment" case is handled by trackEnded() clearing the
    // prior job first, then a fresh enqueue. Excludes a job already
    // finalizing: finalizeJob is slow (300ms settle delay, a flush, and a
    // forever-retrying /complete call under network stress) before it ever
    // reaches removeFromActive, so a fast unpublish+republish (confirmed
    // real: LiveKit's own reconnect-and-republish cycle, or an internal
    // track-restart) landing its enqueue() inside that window used to be
    // silently swallowed by this same check - permanently losing that track
    // for the rest of the class with no further signal, since nothing else
    // ever re-triggers enqueue() for the same identity+trackType. A job
    // that's finalizing is already winding down and no longer holds any
    // claim on the live track, so it's safe to let a fresh job start
    // alongside it.
    if (this.active.some((j) => j.identity === identity && j.trackType === trackType && !j.finalizing)) return;

    const job: Job = {
      classId: this.classId,
      identity,
      trackType,
      getTrack,
      getExtraAudioTrack,
      enqueuedAt: Date.now(),
      status: "queued",
      parts: [],
      nextPartNumber: 1,
      pendingBlobs: [],
      pendingBytes: 0,
      retryCount: 0,
      bufferStartedAt: 0, // real value set in startJob once recording actually begins
      recordingStartedAt: 0, // real value set in startJob once recording actually begins
      lastDataAt: 0, // real value set in armRecorder once a MediaRecorder is actually attached
      finalizing: false,
      rotating: false,
      currentVideoBitrateBps: trackType === "camera" || trackType === "screen" || trackType === "economy" ? defaultBitrateFor(trackType) : undefined,
      uploadThroughputSamples: [],
      lastBitrateAdaptAt: Date.now(),
    };
    this.active.push(job);
    this.startJob(job).catch((err) => {
      console.error(`[ClientRecorder] Failed to start job ${job.identity}/${job.trackType}:`, err);
      job.status = "failed";
      this.emitProgress();
    });
    this.emitProgress();
  }

  /** Call the moment a track unpublishes/unsubscribes (student left, cam toggled off). */
  async trackEnded(identity: string, trackType: TrackType) {
    const job = this.active.find((j) => j.identity === identity && j.trackType === trackType);
    if (!job) return;
    await this.finalizeJob(job);
  }

  /** True once every known job has reached 'confirmed'. Used to gate Leave/End Class. */
  isSettled(): boolean {
    return this.active.every((j) => j.status === "confirmed" || j.status === "failed");
  }

  getProgress(): RecorderProgress[] {
    return this.active.map((j) => ({ identity: j.identity, trackType: j.trackType, status: j.status }));
  }

  /** Best-effort metadata for the beforeunload CLIENT_RECORDING_LOST beacon - see TeacherClassroom.tsx. */
  getUnfinishedForBeacon(): { identity: string; trackType: TrackType; key?: string; uploadId?: string }[] {
    return this.active
      .filter((j) => j.status !== "confirmed")
      .map((j) => ({ identity: j.identity, trackType: j.trackType, key: j.key, uploadId: j.uploadId }));
  }

  destroy() {
    this.destroyed = true;
    if (this.stallCheckHandle) clearInterval(this.stallCheckHandle);
    for (const job of this.active) {
      try {
        job.recorder?.stop();
      } catch {}
    }
  }

  private backoffFor(attempt: number): number {
    return Math.min(RETRY_BACKOFF_BASE_MS * 2 ** Math.min(attempt, 6), RETRY_BACKOFF_MAX_MS);
  }

  // Total bytes currently sitting buffered-but-not-yet-uploaded across every
  // job (per-job pendingBytes still local, plus whatever's already queued
  // for upload) - see BUFFERED_BYTES_WARN_THRESHOLD's comment.
  private totalBufferedBytes(): number {
    const perJob = this.active.reduce((sum, j) => sum + j.pendingBytes, 0);
    const queued = this.uploadQueue.reduce((sum, item) => sum + item.blob.size, 0);
    return perJob + queued;
  }

  // FCFS: pulls the OLDEST queued upload first, up to UPLOAD_CONCURRENCY_LIMIT
  // concurrent PUTs, regardless of which track it belongs to. Recording is
  // unaffected by this queue's depth - see the module comment. A job stuck
  // deep in handlePartFailure's retry-forever loop does hold its concurrency
  // slot for the duration (it's asleep on backoff, not spinning) - an
  // accepted tradeoff of "never lose data" over strict fairness.
  private pumpUploadQueue() {
    while (this.inFlightUploads < UPLOAD_CONCURRENCY_LIMIT && this.uploadQueue.length > 0) {
      const item = this.uploadQueue.shift()!;
      this.inFlightUploads++;
      this.uploadPart(item.job, item.blob).then(
        () => item.resolve(),
        (err) => item.reject(err),
      ).finally(() => {
        this.inFlightUploads--;
        this.pumpUploadQueue();
      });
    }
  }

  // Retries a fresh /init forever (capped backoff) until it succeeds or the
  // recorder itself is destroyed - shared by startJob (first segment),
  // handlePartFailure (dead uploadId, same segment), rotateSegment (opening
  // the next segment) and abandonSegmentUnderMemoryPressure. Mutates
  // job.uploadId/key/recordingId/parts in place; callers still own
  // job.status/recordingStartedAt/bufferStartedAt.
  private async initSegment(job: Job): Promise<boolean> {
    while (!this.destroyed) {
      try {
        const data = await fetchJson(`${this.apiBase}/api/client-recording/init`, {
          method: "POST",
          headers: this.authHeaders(),
          body: JSON.stringify({ classId: this.classId, identity: job.identity, trackType: job.trackType }),
        });
        if (!data.success) throw new Error(data.error || "init failed");
        job.uploadId = data.uploadId;
        job.key = data.key;
        job.recordingId = data.recordingId;
        job.parts = [];
        job.nextPartNumber = 1;
        job.retryCount = 0;
        return true;
      } catch (err) {
        job.retryCount++;
        console.error(`[ClientRecorder] init failed for ${job.identity}/${job.trackType} (attempt ${job.retryCount}), retrying:`, err);
        this.emitProgress();
        await new Promise((r) => setTimeout(r, this.backoffFor(job.retryCount)));
      }
    }
    return false;
  }

  // Track genuinely gone (never had a live track at record-start, or the
  // stall watchdog/memory-pressure recovery found it gone on restart) -
  // abort whatever /init segment is currently open and drop the job.
  private abandonJob(job: Job, reason: string) {
    console.error(`[ClientRecorder] ${reason} for ${job.identity}/${job.trackType}, abandoning job.`);
    this.onDiagnostic?.(
      "CLIENT_RECORDING_JOB_ABANDONED",
      "error",
      `${reason} (${job.trackType})`,
      { identity: job.identity, trackType: job.trackType, reason },
    );
    if (job.key && job.uploadId) {
      fetch(`${this.apiBase}/api/client-recording/abort`, {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify({ classId: this.classId, key: job.key, uploadId: job.uploadId }),
      }).catch(() => {});
    }
    job.status = "failed";
    this.removeFromActive(job);
  }

  // Creates and starts a fresh MediaRecorder against the job's current live
  // track, wiring ondataavailable/onerror - shared by startJob (first
  // segment), rotateSegment (every later segment - see that function's own
  // comment for why a genuinely fresh recorder matters) and
  // abandonSegmentUnderMemoryPressure.
  private armRecorder(job: Job, track: MediaStreamTrack) {
    // Fire-and-forget - applyConstraints() takes effect on the live track
    // asynchronously regardless of whether MediaRecorder has already
    // attached to it, so this never needs to block recorder start.
    if (job.currentVideoBitrateBps !== undefined) {
      capTrackHeight(track, maxHeightFor(job.trackType, !!job.saveMode)).catch(() => {});
    }
    // 'economy' jobs combine the screenshare video track with a separately
    // mixed audio track (see Job.getExtraAudioTrack) into ONE MediaStream -
    // MediaRecorder natively muxes both into a single webm with no extra
    // sync/post-processing needed. Every other trackType is video-only or
    // audio-only, same as before.
    const extraAudio = job.getExtraAudioTrack?.();
    const stream = new MediaStream(extraAudio ? [track, extraAudio] : [track]);
    const options: MediaRecorderOptions = { mimeType: pickMimeType(job.trackType) };
    // #9 adaptive bitrate -- only meaningful for video job types (undefined
    // for audio, matching enqueue()'s own gate). Takes effect from this
    // MediaRecorder session onward; a mid-segment change needs rotateSegment
    // to actually apply (bitrate can't be changed on a live MediaRecorder).
    if (job.currentVideoBitrateBps) {
      options.videoBitsPerSecond = job.currentVideoBitrateBps;
    }
    const recorder = new MediaRecorder(stream, options);
    job.recorder = recorder;
    job.lastDataAt = Date.now();
    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data && e.data.size > 0) {
        job.lastDataAt = Date.now();
        this.bufferChunk(job, e.data);
      }
    };
    recorder.onerror = (e) => {
      console.error(`[ClientRecorder] MediaRecorder error for ${job.identity}/${job.trackType}:`, e);
    };
    recorder.start(CHUNK_MS);
  }

  private async startJob(job: Job) {
    const ok = await this.initSegment(job);
    if (!ok) return; // only false if this.destroyed fired mid-retry

    // Resolved now, not at enqueue() time - see Job.getTrack's comment.
    const track = job.getTrack();
    if (!track) {
      this.abandonJob(job, "Track gone by record-start");
      return;
    }

    job.status = "recording";
    job.bufferStartedAt = Date.now();
    job.recordingStartedAt = Date.now();
    this.emitProgress();
    this.armRecorder(job, track);
  }

  // Checked every STALL_CHECK_MS against every actively-recording job,
  // independent of anything upload-related. A stalled encoder (no
  // ondataavailable at all for 2x CHUNK_MS while supposedly 'recording')
  // would otherwise sit silently producing nothing for the rest of the
  // class - direct extension of this file's retry-forever philosophy.
  private checkStalls() {
    if (this.destroyed) return;
    const stallDeadline = 2 * CHUNK_MS;
    for (const job of this.active) {
      if (job.status === "recording" && job.lastDataAt > 0 && Date.now() - job.lastDataAt >= stallDeadline) {
        // Optimistically bump lastDataAt before the (async) restart even
        // begins - rotateSegment's own `rotating` guard already prevents a
        // genuine double-restart, but without this the watchdog would keep
        // re-logging/re-entering every tick while the first restart is
        // still in flight.
        job.lastDataAt = Date.now();
        console.error(`[ClientRecorder] Encoder stall detected for ${job.identity}/${job.trackType}, restarting recorder.`);
        this.rotateSegment(job).catch((err) => {
          console.error(`[ClientRecorder] Encoder-stall restart failed for ${job.identity}/${job.trackType}:`, err);
        });
      }
    }
  }

  // #9 adaptive bitrate. Checked every STALL_CHECK_MS alongside checkStalls,
  // gated separately per job by BITRATE_ADAPT_COOLDOWN_MS (much coarser than
  // the stall check's own cadence - see that constant's comment). Acts only
  // on video jobs with enough recent throughput samples to trust an average
  // over a single fluke part.
  private checkBitrateAdaptation() {
    if (this.destroyed) return;
    const now = Date.now();
    for (const job of this.active) {
      if (job.currentVideoBitrateBps === undefined) continue; // audio job
      if (job.uploadThroughputSamples.length < THROUGHPUT_SAMPLE_WINDOW) continue;
      if (now - job.lastBitrateAdaptAt < BITRATE_ADAPT_COOLDOWN_MS) continue;

      const avgThroughputBps =
        job.uploadThroughputSamples.reduce((a, b) => a + b, 0) / job.uploadThroughputSamples.length;
      const requiredBytesPerSec = job.currentVideoBitrateBps / 8;

      let nextBitrate = job.currentVideoBitrateBps;
      if (avgThroughputBps < requiredBytesPerSec * 0.6) {
        // Uplink is sustainedly slower than what's being encoded - parts
        // will keep piling up in the upload queue faster than they drain.
        nextBitrate = Math.max(MIN_VIDEO_BITRATE_BPS, Math.round(job.currentVideoBitrateBps * BITRATE_STEP_DOWN_FACTOR));
      } else if (avgThroughputBps > requiredBytesPerSec * 3) {
        // Comfortable headroom - recover toward the default rather than
        // staying permanently degraded from one earlier bad patch.
        nextBitrate = Math.min(defaultBitrateFor(job.trackType), Math.round(job.currentVideoBitrateBps * BITRATE_STEP_UP_FACTOR));
      }

      if (nextBitrate !== job.currentVideoBitrateBps) {
        console.log(
          `[ClientRecorder] Adaptive bitrate for ${job.identity}/${job.trackType}: ${job.currentVideoBitrateBps} -> ${nextBitrate} bps (avg upload throughput ${Math.round(avgThroughputBps)} B/s)`,
        );
        job.currentVideoBitrateBps = nextBitrate;
        job.lastBitrateAdaptAt = now;
        job.uploadThroughputSamples = []; // don't re-judge the OLD bitrate's samples against the NEW one
        this.rotateSegment(job).catch((err) => {
          console.error(`[ClientRecorder] Bitrate-adapt restart failed for ${job.identity}/${job.trackType}:`, err);
        });
      } else {
        job.lastBitrateAdaptAt = now; // still checked the cooldown's worth of samples; don't re-check every tick
      }
    }
  }

  // Accumulates raw MediaRecorder chunks and only ships a real S3 part once
  // the buffer clears MIN_PART_BYTES - see that constant's comment for why a
  // single 10s chunk can't be uploaded as its own part.
  private bufferChunk(job: Job, blob: Blob) {
    // Job has already been given up on (track gone, memory-pressure drop
    // mid-flight) - drop further chunks rather than growing an unbounded
    // buffer nobody will ever flush.
    if (job.status === "failed") return;
    job.pendingBlobs.push(blob);
    job.pendingBytes += blob.size;

    // Checked BEFORE the normal flush/rotate decision below, and as its own
    // separate branch (not inside flushBuffer) - flushBuffer is also called
    // from inside rotateSegment's own sequence, and folding this check in
    // there risks firing mid-rotation and racing that function's own
    // /complete + /init calls. Checking here instead means at most one of
    // {hard-limit drop, size flush, time rotation} ever fires per chunk.
    const totalBuffered = this.totalBufferedBytes();
    if (totalBuffered >= BUFFERED_BYTES_HARD_LIMIT) {
      this.abandonSegmentUnderMemoryPressure(job, totalBuffered).catch((err) => {
        console.error(`[ClientRecorder] Failed to recover after memory-pressure drop for ${job.identity}/${job.trackType}:`, err);
      });
      return;
    }
    if (totalBuffered >= BUFFERED_BYTES_WARN_THRESHOLD) {
      if (!this.bufferedBytesWarned) {
        this.bufferedBytesWarned = true;
        console.warn(`[ClientRecorder] Total buffered-but-not-yet-uploaded bytes crossed ${(BUFFERED_BYTES_WARN_THRESHOLD / 1024 / 1024).toFixed(0)}MB (currently ~${(totalBuffered / 1024 / 1024).toFixed(0)}MB, ${this.uploadQueue.length} queued uploads) - uploads are falling behind capture. No data is being dropped, but this tab's memory usage will keep climbing until the network catches up.`);
      }
    } else {
      this.bufferedBytesWarned = false;
    }

    if (job.pendingBytes >= MIN_PART_BYTES) {
      // Fire-and-forget (ondataavailable can't be async) - failure handling
      // happens inside uploadPart/handlePartFailure, which retries forever
      // and never rejects except on this.destroyed; this just needs to not
      // become an unhandled rejection in that one case.
      this.flushBuffer(job).catch(() => {});
    } else if (Date.now() - job.bufferStartedAt >= MAX_BUFFER_MS) {
      this.rotateSegment(job).catch((err) => {
        console.error(`[ClientRecorder] Segment rotation failed for ${job.identity}/${job.trackType}:`, err);
      });
    }
  }

  // Fire-and-forget from callers mid-recording (ondataavailable can't be
  // async); finalizeJob/rotateSegment await the final flush directly
  // instead. Queues the buffered blob for upload FCFS (see
  // uploadQueue/pumpUploadQueue) rather than uploading immediately - the
  // local buffer is cleared here either way, so this job's own memory
  // footprint doesn't grow while its upload waits its turn.
  private flushBuffer(job: Job): Promise<void> {
    if (job.pendingBytes === 0) return Promise.resolve();
    const combined = new Blob(job.pendingBlobs, { type: job.pendingBlobs[0]?.type });
    job.pendingBlobs = [];
    job.pendingBytes = 0;
    job.bufferStartedAt = Date.now();
    return new Promise<void>((resolve, reject) => {
      this.uploadQueue.push({ job, blob: combined, resolve, reject });
      this.pumpUploadQueue();
    });
  }

  // Last-resort path when BUFFERED_BYTES_HARD_LIMIT is breached - see that
  // constant's comment. Drops exactly this job's currently-buffered chunks
  // (never uploaded; the current segment's multipart upload is aborted, not
  // completed with a gap) and opens a genuinely fresh, self-contained
  // segment so the rest of this track keeps recording normally. Whichever
  // job's chunk happened to tip the global total over the limit pays the
  // cost - simple, deterministic, and self-limiting.
  private async abandonSegmentUnderMemoryPressure(job: Job, totalBufferedAtDropTime: number): Promise<void> {
    const droppedBytes = job.pendingBytes;
    console.error(`[ClientRecorder] MEMORY PROTECTION: dropping ${(droppedBytes / 1024 / 1024).toFixed(1)}MB for ${job.identity}/${job.trackType} - total buffered-but-unuploaded reached ${(totalBufferedAtDropTime / 1024 / 1024).toFixed(0)}MB (hard limit ${(BUFFERED_BYTES_HARD_LIMIT / 1024 / 1024).toFixed(0)}MB). This segment is incomplete; a fresh segment starts now so the rest of this track keeps recording.`);
    job.pendingBlobs = [];
    job.pendingBytes = 0;

    if (job.key && job.uploadId) {
      const deadKey = job.key, deadUploadId = job.uploadId;
      fetch(`${this.apiBase}/api/client-recording/abort`, {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify({ classId: this.classId, key: deadKey, uploadId: deadUploadId }),
      }).catch(() => {});
    }

    // Same "genuinely fresh MediaRecorder session" requirement as
    // rotateSegment - a new segment sharing the old, still-running recorder
    // would be headerless and undecodable again. We're actively shedding
    // load here, not trying to salvage one more chunk, so no wait for a
    // final dataavailable - just stop and move on.
    try { job.recorder?.stop(); } catch {}

    const ok = await this.initSegment(job);
    if (!ok) return; // this.destroyed fired mid-retry
    job.bufferStartedAt = Date.now();
    job.recordingStartedAt = Date.now();

    const track = job.getTrack();
    if (!track) {
      this.abandonJob(job, "Track gone after memory-pressure drop");
      return;
    }
    this.armRecorder(job, track);
    job.status = "recording";
    this.emitProgress();
  }

  private async uploadPart(job: Job, blob: Blob): Promise<void> {
    const partNumber = job.nextPartNumber++;
    job.status = "uploading";
    this.emitProgress();
    // Chunks upload in parallel, order is reconstructed at /complete via each
    // part's own partNumber, matching how S3 multipart expects parts
    // (order-independent upload, ordered completion manifest).
    try {
      await withRetry(async () => {
        const urlData = await fetchJson(`${this.apiBase}/api/client-recording/part-url`, {
          method: "POST",
          headers: this.authHeaders(),
          body: JSON.stringify({ classId: this.classId, key: job.key, uploadId: job.uploadId, partNumber }),
        });
        if (!urlData.success) throw new Error(urlData.error || "part-url failed");

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), PART_UPLOAD_TIMEOUT_MS);
        const uploadStartedAt = Date.now();
        try {
          const putRes = await fetch(urlData.signedUrl, { method: "PUT", body: blob, signal: controller.signal });
          if (!putRes.ok) throw new Error(`S3 part upload failed: ${putRes.status}`);
          const etag = putRes.headers.get("ETag");
          if (!etag) throw new Error("S3 did not return an ETag for the uploaded part");
          job.parts.push({ partNumber, etag });
          // #9 adaptive bitrate's input signal -- only meaningful for video
          // jobs (currentVideoBitrateBps undefined for audio, so this is
          // simply never read for those). A very short elapsed time (fast
          // local network, big part) would produce a wildly inflated
          // bytes/sec outlier; floor it so one lucky fast part can't mask a
          // genuinely struggling connection on the very next check.
          if (job.currentVideoBitrateBps !== undefined) {
            const elapsedSec = Math.max(0.25, (Date.now() - uploadStartedAt) / 1000);
            job.uploadThroughputSamples.push(blob.size / elapsedSec);
            if (job.uploadThroughputSamples.length > THROUGHPUT_SAMPLE_WINDOW) {
              job.uploadThroughputSamples.shift();
            }
          }
        } finally {
          clearTimeout(timeout);
        }
      });
    } catch (err) {
      await this.handlePartFailure(job, blob, err);
    }
  }

  // A part exhausted its own per-request retries (withRetry, 3x backoff) -
  // the multipart upload itself may be the problem (expired/broken
  // uploadId), not just one flaky request. Gets a fresh /init (new uploadId,
  // same still-live MediaRecorder, no data lost) and retries the same blob
  // as part 1 of the new upload - forever, capped backoff, never gives up
  // (see RETRY_BACKOFF_MAX_MS's comment). The recorder is never stopped
  // here, so the track keeps recording uninterrupted through however long
  // the network stays down.
  private async handlePartFailure(job: Job, blob: Blob, err: unknown): Promise<void> {
    job.retryCount++;
    console.error(`[ClientRecorder] Part upload failed for ${job.identity}/${job.trackType} (attempt ${job.retryCount}), will retry:`, err);
    this.emitProgress();

    // Best-effort cleanup of the dead upload - the bucket's own
    // AbortIncompleteMultipartUpload lifecycle rule is the real backstop if
    // this doesn't land (job's mid-failure, this must not block on it).
    if (job.key && job.uploadId) {
      const deadKey = job.key, deadUploadId = job.uploadId;
      fetch(`${this.apiBase}/api/client-recording/abort`, {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify({ classId: this.classId, key: deadKey, uploadId: deadUploadId }),
      }).catch(() => {});
    }

    await new Promise((r) => setTimeout(r, this.backoffFor(job.retryCount)));
    if (this.destroyed) return;

    const ok = await this.initSegment(job);
    if (!ok) return; // this.destroyed fired mid-retry
    job.recordingStartedAt = Date.now();

    // The bytes that failed weren't lost, only their upload target was -
    // retry them as the first part of the fresh upload.
    await this.uploadPart(job, blob);
  }

  // Single attempt at /complete - no abort-on-failure here, since the parts
  // already sitting on S3 are exactly what we don't want to throw away.
  // Callers decide how to retry (finalizeJob retries in place and blocks
  // exit; rotateSegment hands off to completeSegmentInBackground so live
  // recording of the NEXT segment isn't held up by the old one's
  // completion).
  private async attemptComplete(seg: Pick<Job, "identity" | "trackType" | "key" | "uploadId" | "recordingId" | "parts">): Promise<boolean> {
    if (!seg.key || !seg.uploadId || !seg.recordingId) return false;
    // Read fresh at complete-time, not enqueue-time, so this segment's stats
    // reflect only what happened during this segment's own window.
    const audioStats = this.getAudioStats?.(seg.identity, seg.trackType) ?? undefined;
    try {
      await withRetry(async () => {
        const data = await fetchJson(`${this.apiBase}/api/client-recording/complete`, {
          method: "POST",
          headers: this.authHeaders(),
          body: JSON.stringify({
            classId: this.classId,
            identity: seg.identity,
            trackType: seg.trackType,
            recordingId: seg.recordingId,
            key: seg.key,
            uploadId: seg.uploadId,
            parts: seg.parts.slice().sort((a, b) => a.partNumber - b.partNumber),
            ...(audioStats ? { audioStats } : {}),
          }),
        });
        if (!data.success) throw new Error(data.error || "complete failed");
      }, 2);
      return true;
    } catch (err) {
      console.error(`[ClientRecorder] /complete failed for ${seg.identity}/${seg.trackType}, will retry:`, err);
      return false;
    }
  }

  // Retries a completed-but-unconfirmed segment forever in the background
  // (capped backoff), without holding up whatever's actively recording -
  // used by rotateSegment once the job has already moved on to its next
  // segment. Parts are already durable on S3; only this /complete call needs
  // to eventually land.
  private completeSegmentInBackground(seg: Pick<Job, "identity" | "trackType" | "key" | "uploadId" | "recordingId" | "parts">) {
    const attempt = async (n: number): Promise<void> => {
      if (this.destroyed) return;
      const ok = await this.attemptComplete(seg);
      if (ok) return;
      await new Promise((r) => setTimeout(r, this.backoffFor(n)));
      if (this.destroyed) return;
      return attempt(n + 1);
    };
    attempt(1).catch(() => {});
  }

  // A track that never reaches MIN_PART_BYTES within MAX_BUFFER_MS (mic
  // audio especially) would otherwise sit with nothing durably saved for the
  // entire class. Closes out the current segment right now - its buffered
  // bytes become that segment's final part, exempt from S3's 5MB minimum -
  // then immediately opens a fresh segment and keeps recording into it.
  // Same segmentIndex convention a republish already produces server-side;
  // the replay player needs no changes. Also the encoder-stall watchdog's
  // recovery path - a stalled recorder's segment is closed out and a fresh
  // recorder armed on the same track, same as a normal timeout rotation.
  //
  // Critical: a MediaRecorder only ever writes the mandatory EBML/Segment/
  // Tracks container header ONCE, at its true start(). This function used to
  // just swap job.key/uploadId/recordingId to a new S3 target while leaving
  // the SAME MediaRecorder running underneath - which silently produced a
  // headerless, permanently undecodable file for every segment after the
  // first, for the entire lifetime of every track that ever rotates this
  // way (mic always does, since audio essentially never crosses
  // MIN_PART_BYTES within MAX_BUFFER_MS; screen-share usually does too).
  // Confirmed in prod: segment_index >= 1 files failed ffprobe with "EBML
  // header parsing failed", and concatenating segment_index 0's bytes with
  // segment_index 1's raw bytes produced a valid, playable stream - proving
  // the "corrupt" file was really just a headerless continuation fragment of
  // one unbroken encoder session. Fix: actually stop() the old recorder and
  // start() a brand new one against the same track for each new segment, so
  // every segment is a genuinely standalone-decodable file. This costs a
  // small (sub-second, typically) real gap in that track's captured content
  // at each rotation boundary while the old segment's final bytes flush and
  // the new upload target is provisioned - an acceptable, honest gap, vastly
  // better than every segment past the first being silently unplayable.
  //
  // The OLD segment's final flush is still awaited here (uses job's own
  // mutable key/uploadId/parts fields, so it must finish - or the retry loop
  // inside it must settle - before those fields get reassigned to the new
  // segment). Only the /complete call itself is hidden behind
  // completeSegmentInBackground: that's the slower of the two round trips
  // under load, and unlike the flush it operates on a plain snapshot object,
  // so it's safe to let it keep retrying in the background while the new
  // segment is already recording. A prolonged network outage during the
  // flush step will still pause this track's active capture until it
  // resolves - a known, accepted tradeoff of "never lose data" over
  // zero-gap capture; recording resumes automatically once the flush
  // succeeds.
  private async rotateSegment(job: Job) {
    if (job.rotating) return;
    job.rotating = true;
    try {
      await this.rotateSegmentInner(job);
    } finally {
      job.rotating = false;
    }
  }

  private async rotateSegmentInner(job: Job) {
    const oldRecorder = job.recorder;
    if (oldRecorder && oldRecorder.state !== "inactive") {
      await new Promise<void>((resolve) => {
        // The spec guarantees any final 'dataavailable' fires before 'stop'
        // - waiting for stop() itself (rather than a fixed delay) is the
        // real guarantee that no more chunks are coming from this recorder
        // before we start a fresh one on the same track.
        oldRecorder.onstop = () => resolve();
        try {
          oldRecorder.stop();
        } catch {
          resolve();
        }
      });
    }
    if (this.destroyed) return;

    if (job.pendingBytes > 0) {
      await this.flushBuffer(job);
    }
    if (this.destroyed || job.status === "failed") return;

    // Hand off the OLD segment's /complete to the background - see this
    // function's own comment - before touching job.key/uploadId/parts again
    // for the new segment.
    if (job.key && job.uploadId && job.recordingId) {
      if (job.parts.length > 0) {
        this.completeSegmentInBackground({
          identity: job.identity,
          trackType: job.trackType,
          key: job.key,
          uploadId: job.uploadId,
          recordingId: job.recordingId,
          parts: job.parts,
        });
      } else {
        // Never got a single part (e.g. the stall watchdog caught a recorder
        // that died before producing anything) - nothing to complete.
        const deadKey = job.key, deadUploadId = job.uploadId;
        fetch(`${this.apiBase}/api/client-recording/abort`, {
          method: "POST",
          headers: this.authHeaders(),
          body: JSON.stringify({ classId: this.classId, key: deadKey, uploadId: deadUploadId }),
        }).catch(() => {});
      }
    }

    const ok = await this.initSegment(job);
    if (!ok) return; // this.destroyed fired mid-retry
    job.bufferStartedAt = Date.now();
    job.recordingStartedAt = Date.now();

    // Resolved fresh, not reused from whatever startJob captured - see
    // Job.getTrack's comment. Retried a few times over ~1.5s before giving
    // up: a real unpublish already routes through trackEnded()/a fresh
    // enqueue() elsewhere, so a transient miss here (getTrack's ref/pub
    // resolving through an internal LiveKit track-restart, observed in prod
    // as a track that silently stopped recording for the rest of a class
    // with no further signal) is far more likely to resolve on its own
    // within a second or two than to be genuinely permanent.
    let track = job.getTrack();
    let staleAttempts = 0;
    // Screen-share tracks can legitimately stay gone longer than camera
    // tracks mid-rotation (OS re-permission prompt, display change) --
    // give them a longer budget before abandoning the job.
    const maxAttempts = job.trackType === "screen" || job.trackType === "economy" ? 10 : 5;
    for (let attempt = 0; !track && attempt < maxAttempts; attempt++) {
      staleAttempts++;
      await new Promise((r) => setTimeout(r, 300));
      if (this.destroyed || (job.status as JobStatus) === "failed") return;
      track = job.getTrack();
    }
    if (!track) {
      this.abandonJob(job, "Track gone during segment rotation");
      return;
    }
    if (staleAttempts > 0) {
      this.onDiagnostic?.(
        "CLIENT_RECORDING_TRACK_RECOVERED",
        "warning",
        `getTrack() resolved again after ${staleAttempts} retr${staleAttempts === 1 ? "y" : "ies"} during segment rotation (${job.trackType})`,
        { identity: job.identity, trackType: job.trackType, staleAttempts },
      );
    }

    // Fresh MediaRecorder for the fresh segment - a new encoder session
    // with its own real header, genuinely standalone-decodable from here.
    this.armRecorder(job, track);
    job.status = "recording";
    this.emitProgress();
  }

  private async finalizeJob(job: Job) {
    // A remote participant's own Leave (TrackUnsubscribed -> trackEnded())
    // and the teacher's End Class (finalizeAll()) can both target the exact
    // same job within milliseconds of each other -- finalizeAll()'s filter
    // only excludes 'confirmed'/'failed' jobs, so a job already mid-finalize
    // (still 'recording'/'uploading') gets picked up and finalized a SECOND
    // time concurrently. Confirmed via a real 2-browser repro: both calls
    // hit /complete for the same recordingId within ~100ms. Whichever call
    // gets here first wins; any later concurrent call is a no-op.
    if (job.finalizing) return;
    job.finalizing = true;
    try {
      job.recorder?.stop();
    } catch {}
    // Let any in-flight ondataavailable/upload for the final chunk settle
    // before completing - MediaRecorder fires one last dataavailable shortly
    // after stop().
    await new Promise((r) => setTimeout(r, 300));

    // Whatever's left in the buffer becomes the final part - S3 exempts the
    // last part from the 5MB minimum, so this is safe at any size.
    if (job.status !== "failed" && job.pendingBytes > 0) {
      await this.flushBuffer(job).catch(() => {});
    }

    // See MIN_SEGMENT_MS's comment - a segment this short reliably produces
    // an undecodable file even though the upload itself succeeds, so treat
    // it the same as a failed job rather than completing it.
    if (job.status !== "failed" && Date.now() - job.recordingStartedAt < MIN_SEGMENT_MS) {
      job.status = "failed";
    }

    if (job.status === "failed" || !job.key || !job.uploadId || !job.recordingId) {
      // Nothing coherent to complete - leave endedAt null server-side so the
      // dead-class watchdog / CLIENT_RECORDING_LOST path picks it up. Clean
      // up the multipart upload itself (any parts already flushed above) so
      // it doesn't just sit there until S3's lifecycle rule catches it.
      if (job.key && job.uploadId) {
        fetch(`${this.apiBase}/api/client-recording/abort`, {
          method: "POST",
          headers: this.authHeaders(),
          body: JSON.stringify({ classId: this.classId, key: job.key, uploadId: job.uploadId }),
        }).catch(() => {});
      }
      this.removeFromActive(job);
      return;
    }

    // Retry /complete forever (capped backoff) rather than aborting the
    // multipart upload and giving up - this call blocks finalizeAll(), which
    // is exactly what should happen: the teacher's Leave/End Class stays on
    // the "saving your recording" screen until this genuinely lands, or the
    // tab itself goes away (this.destroyed).
    let ok = await this.attemptComplete(job);
    let attempt = 0;
    while (!ok && !this.destroyed) {
      attempt++;
      job.retryCount = attempt;
      this.emitProgress();
      await new Promise((r) => setTimeout(r, this.backoffFor(attempt)));
      ok = await this.attemptComplete(job);
    }
    job.status = ok ? "confirmed" : "failed";
    this.emitProgress();
  }

  private removeFromActive(job: Job) {
    this.active = this.active.filter((j) => j !== job);
    this.emitProgress();
  }

  /**
   * Called by TeacherClassroom.tsx when the teacher tries to Leave/End Class.
   * Every track starts recording the instant it's enqueued (see the module
   * comment), so there's no longer a "never claimed a slot" case to report
   * here - the return type is kept (always empty) so the caller's existing
   * CLIENT_RECORDING_LOST reporting loop needs no changes.
   */
  async finalizeAll(): Promise<{ identity: string; trackType: TrackType }[]> {
    const toFinalize = [...this.active].filter((j) => j.status !== "confirmed" && j.status !== "failed");
    await Promise.all(toFinalize.map((j) => this.finalizeJob(j)));
    this.emitProgress();
    return [];
  }
}
