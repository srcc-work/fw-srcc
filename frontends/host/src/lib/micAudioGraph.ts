// Client-side mic processing chain, bolted on AFTER Krisp's setProcessor()
// slot (single-occupancy — see TeacherClassroom.tsx's Krisp block) rather
// than competing with it:
//
//   getUserMedia (existing) -> Krisp setProcessor (existing, unchanged)
//     -> MediaStreamAudioSourceNode (reads Krisp's processedTrack)
//     -> DynamicsCompressorNode        [loudness normalization]
//     -> AnalyserNode (RMS tap)        [voice-gate decision + audio-metadata]
//     -> GainNode                      [auto-gate, ramps down during silence]
//     -> MediaStreamAudioDestinationNode -> final published track (outputTrack)
//
// This bypasses setProcessor()'s single slot, so the graph's output is wired
// onto the RTCRtpSender directly (micPub.track.sender.replaceTrack(...)),
// the same internal call setProcessor() itself makes.
//
// Mute compatibility (verified against livekit-client source, not assumed):
// LocalTrack.setTrackMuted() only ever flips `_mediaStreamTrack.enabled` on
// the RAW track object Krisp reads from — it does NOT call
// sender.replaceTrack(null) unless `stopOnMute` is set, which this codebase
// never sets (confirmed: no `stopOnMute = true` anywhere). So muting still
// works correctly with this bypass in place: the raw track goes silent ->
// Krisp's processedTrack goes silent (it has nothing to denoise) -> this
// graph's entire chain (compressor/analyser/gain) carries silence through ->
// outputTrack is silent, exactly matching normal mute behavior, with no
// fighting between LiveKit's own sender calls and this module's.
//
// The one thing that does NOT survive a normal mute is RMS-based mute-nudge
// detection (#4) — if it read this graph's own analyser, it would read
// silence the instant you're muted, defeating the entire point of "nudge me
// if I'm muted but talking." getMonitorRms() below exists specifically to
// solve that: it's fed by a *clone* of the raw pre-Krisp track, taken once
// at setup, before any mute has happened. Per the MediaStreamTrack spec,
// `enabled` is evaluated per track *instance* even though clones share the
// same underlying device source — LiveKit only ever flips `.enabled` on the
// original instance it holds, never on this clone, so the clone keeps
// carrying real mic content through mute/unmute, immune to it by
// construction (not by hoping the browser happens to leave the hardware
// running).

export interface MicAudioGraphHandle {
  /** Feed this into micPub.track.sender.replaceTrack(...). */
  outputTrack: MediaStreamTrack;
  /**
   * 0..1 RMS from a mute-immune clone of the raw pre-Krisp track — for #4
   * (mic-mute nudge): stays live even while the published chain is silent
   * because the teacher is muted.
   */
  getMonitorRms(): number;
  /** 0..1 RMS from the actual published chain (post-compressor) — silences on mute, matching what's really sent. */
  getPublishedRms(): number;
  /** Running avg RMS / silence ratio since the graph was created — for the audio-metadata QA extra. */
  getAudioStats(): { avgRms: number; silenceRatioPct: number };
  destroy(): void;
}

const GATE_ANALYSER_FFT = 512;
// Below this RMS is treated as "silence" for both the auto-gate and the
// audio-stats silence ratio — speech RMS on a typical mic sits well above
// this; ambient room noise commonly sits just under it.
const SILENCE_RMS_THRESHOLD = 0.02;
// Smooth, not instant — an instant gain cut on every micro-pause would chop
// words; these time constants (seconds) approximate a natural-sounding
// noise gate rather than a hard mute.
const GATE_ATTACK_SEC = 0.05; // ramp back up to full gain quickly once speech resumes
const GATE_RELEASE_SEC = 0.4; // ramp down more slowly so trailing syllables aren't clipped
const GATE_FLOOR_GAIN = 0.15; // never fully mutes during "silence" — just attenuates, avoiding a jarring on/off
const STATS_POLL_MS = 250;

function rmsFromAnalyser(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buf);
  let sumSquares = 0;
  for (let i = 0; i < buf.length; i++) {
    const centered = (buf[i] - 128) / 128;
    sumSquares += centered * centered;
  }
  return Math.sqrt(sumSquares / buf.length);
}

export function createMicAudioGraph(opts: {
  publishedInputTrack: MediaStreamTrack; // Krisp's processedTrack (or raw, if Krisp unsupported)
  rawTrackForMonitoring: MediaStreamTrack; // pre-Krisp raw track, cloned for the mute-immune tap
}): MicAudioGraphHandle | null {
  if (typeof AudioContext === "undefined" && typeof (window as any).webkitAudioContext === "undefined") {
    return null;
  }
  const AudioContextCtor: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
  const ctx = new AudioContextCtor();
  // Browsers' autoplay policy starts a fresh AudioContext 'suspended' unless
  // creation is tightly tied to a user gesture — the real-async gaps between
  // the Join Class click and this call (awaiting setMicrophoneEnabled, the
  // dynamic Krisp import) are enough for that link to not hold reliably.
  // Left suspended, nothing here — compressor, gate, the monitor tap — ever
  // actually processes a sample; confirmed live: getMonitorRms() read back
  // zero indefinitely with no error, silently defeating the mic-mute nudge.
  // resume() is safe to call unconditionally (a no-op if already running).
  ctx.resume().catch(() => {});

  const sourceNode = ctx.createMediaStreamSource(new MediaStream([opts.publishedInputTrack]));
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.25;

  const gateAnalyser = ctx.createAnalyser();
  gateAnalyser.fftSize = GATE_ANALYSER_FFT;
  const gateBuf = new Uint8Array(gateAnalyser.fftSize);

  const gainNode = ctx.createGain();
  gainNode.gain.value = 1;

  const destNode = ctx.createMediaStreamDestination();

  sourceNode.connect(compressor);
  compressor.connect(gateAnalyser);
  gateAnalyser.connect(gainNode);
  gainNode.connect(destNode);

  // Mute-immune monitor tap — see module comment. Cloned once, now, before
  // any mute can have happened; independent `enabled` flag from here on.
  const monitorClone = opts.rawTrackForMonitoring.clone();
  const monitorSource = ctx.createMediaStreamSource(new MediaStream([monitorClone]));
  const monitorAnalyser = ctx.createAnalyser();
  monitorAnalyser.fftSize = GATE_ANALYSER_FFT;
  const monitorBuf = new Uint8Array(monitorAnalyser.fftSize);
  monitorSource.connect(monitorAnalyser);

  let statsSampleCount = 0;
  let statsRmsSum = 0;
  let statsSilenceCount = 0;
  let destroyed = false;

  // Auto-gate (#5) + audio-metadata accumulation, one shared poll loop —
  // Web Audio has no clean "onaudioprocess RMS" primitive left
  // (ScriptProcessorNode is deprecated, AudioWorklet is overkill for a
  // simple gate), so this polls the analyser at a fixed interval instead.
  const pollHandle = setInterval(() => {
    if (destroyed) return;
    const rms = rmsFromAnalyser(gateAnalyser, gateBuf);
    const silent = rms < SILENCE_RMS_THRESHOLD;
    const targetGain = silent ? GATE_FLOOR_GAIN : 1;
    const timeConstant = silent ? GATE_RELEASE_SEC : GATE_ATTACK_SEC;
    gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, timeConstant);

    statsSampleCount++;
    statsRmsSum += rms;
    if (silent) statsSilenceCount++;
  }, STATS_POLL_MS);

  return {
    outputTrack: destNode.stream.getAudioTracks()[0],
    getMonitorRms: () => rmsFromAnalyser(monitorAnalyser, monitorBuf),
    getPublishedRms: () => rmsFromAnalyser(gateAnalyser, gateBuf),
    getAudioStats: () => ({
      avgRms: statsSampleCount > 0 ? statsRmsSum / statsSampleCount : 0,
      silenceRatioPct: statsSampleCount > 0 ? (statsSilenceCount / statsSampleCount) * 100 : 0,
    }),
    destroy: () => {
      destroyed = true;
      clearInterval(pollHandle);
      try { monitorClone.stop(); } catch {}
      try { sourceNode.disconnect(); } catch {}
      try { compressor.disconnect(); } catch {}
      try { gateAnalyser.disconnect(); } catch {}
      try { gainNode.disconnect(); } catch {}
      try { monitorSource.disconnect(); } catch {}
      try { monitorAnalyser.disconnect(); } catch {}
      ctx.close().catch(() => {});
    },
  };
}
