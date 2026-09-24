// Client-side "economy" recording audio mixer - combines the teacher's own
// mic output (whatever's actually being published - post-Krisp/post-
// micAudioGraph if those are active, so the mix reflects the same audio
// everyone on the call actually hears) with every subscribed remote
// participant's microphone track into a single WebAudio-mixed
// MediaStreamTrack. Fed into clientRecorder.ts's 'economy' job alongside the
// screenshare video track - see that file's armRecorder for how the two get
// combined into one MediaStream/MediaRecorder, producing one file with
// natively muxed audio+video (no client-side sync needed). Same
// AudioContext-autoplay-unlock pattern as micAudioGraph.ts (ctx.resume()
// unconditionally on creation).
//
// Sources are added/removed live as participants' mic tracks
// subscribe/unsubscribe over the class - see addSource/removeSource. A
// participant leaving mid-recording just drops out of the mix from that
// point on; nothing here restarts the recorder itself (clientRecorder reads
// outputTrack fresh via the job's getExtraAudioTrack closure, and this
// track's identity never changes across mix membership changes, so no
// rotateSegment/restart is needed for a source add/remove).

export interface EconomyAudioMixerHandle {
  /** Stable across the mixer's lifetime - feed into clientRecorder's enqueue() as getExtraAudioTrack. */
  outputTrack: MediaStreamTrack;
  addSource(id: string, track: MediaStreamTrack): void;
  removeSource(id: string): void;
  destroy(): void;
}

export function createEconomyAudioMixer(): EconomyAudioMixerHandle | null {
  if (typeof AudioContext === "undefined" && typeof (window as any).webkitAudioContext === "undefined") {
    return null;
  }
  const AudioContextCtor: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
  const ctx = new AudioContextCtor();
  // See micAudioGraph.ts's identical call for why this is unconditional and
  // fire-and-forget - a fresh AudioContext can start 'suspended' depending on
  // how tightly tied to a user gesture this creation is, and a suspended
  // context silently mixes nothing with no error.
  ctx.resume().catch(() => {});

  const destNode = ctx.createMediaStreamDestination();
  // Every source connects through this compressor rather than straight to
  // destNode at gain 1.0 - two+ people talking at once (teacher talking over
  // a student answering, a common case) sums their signals linearly,
  // routinely pushing the combined waveform past +-1.0 and hard-clipping
  // into harsh distortion in the recorded file only (never audible live,
  // since each participant's own live playback is unmixed - this only ever
  // affects the recording). A compressor between the gain stage and the
  // destination smooths that down to a clean, if slightly quieter, mix
  // instead of digital clipping.
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 18;
  compressor.ratio.value = 8;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  compressor.connect(destNode);
  const sources = new Map<string, { sourceNode: MediaStreamAudioSourceNode; gainNode: GainNode }>();
  let destroyed = false;

  return {
    outputTrack: destNode.stream.getAudioTracks()[0],
    // Replaces rather than no-ops on a repeat call for the same id - the
    // local teacher mic's real published track can settle onto a different
    // MediaStreamTrack instance shortly after publish (Krisp/micAudioGraph
    // setup finishing asynchronously - same race TeacherClassroom.tsx's
    // buildLocalGetTrack has to account for), and unlike clientRecorder's
    // Job.getTrack (re-resolved lazily on every (re)arm), a WebAudio
    // MediaStreamAudioSourceNode binds to one concrete track instance for
    // good - so a later, fresher call for the same id needs to actually
    // swap the graph node, not be dropped as a dedup no-op.
    addSource(id: string, track: MediaStreamTrack) {
      if (destroyed) return;
      const existing = sources.get(id);
      if (existing) {
        try { existing.sourceNode.disconnect(); } catch {}
        try { existing.gainNode.disconnect(); } catch {}
        sources.delete(id);
      }
      const sourceNode = ctx.createMediaStreamSource(new MediaStream([track]));
      const gainNode = ctx.createGain();
      gainNode.gain.value = 1;
      sourceNode.connect(gainNode);
      gainNode.connect(compressor);
      sources.set(id, { sourceNode, gainNode });
    },
    removeSource(id: string) {
      const entry = sources.get(id);
      if (!entry) return;
      try { entry.sourceNode.disconnect(); } catch {}
      try { entry.gainNode.disconnect(); } catch {}
      sources.delete(id);
    },
    destroy() {
      destroyed = true;
      for (const entry of sources.values()) {
        try { entry.sourceNode.disconnect(); } catch {}
        try { entry.gainNode.disconnect(); } catch {}
      }
      sources.clear();
      ctx.close().catch(() => {});
    },
  };
}
