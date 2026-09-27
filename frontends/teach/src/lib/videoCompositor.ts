// Shared canvas-compositing infra for #7 (watermark), #8 (webcam PiP on
// screen-share), #10 (live captions burn-in). NOT implemented via LiveKit's
// track.setProcessor() -- that mechanism is a single slot per track (see
// startCompositorDriver's own comment for the confirmed reason two
// setProcessor() calls can't stack), and #1's background blur also needs
// that slot, so this module instead runs its own manual draw loop
// (startCompositorDriver) and applies its output directly onto the
// RTCRtpSender via replaceTrack(), the same bypass technique
// micAudioGraph.ts already uses to stack on top of Krisp for audio.
//
// One driver per SOURCE ('camera' | 'screen'), not per feature -- camera
// and screen-share are each published/toggled independently by
// TeacherClassroom.tsx/ClassroomControls.tsx, and every feature that wants
// to draw onto a given source's frames registers a layer into that source's
// shared registry rather than each needing its own draw loop.
//
// Idle-cost guard: this module never touches the track publication itself
// -- it doesn't hold a reference to it, and re-deriving one here would
// duplicate state the component already owns. Instead it notifies via
// registerCompositorCallback() on every 0->1 / 1->0 layer-count transition;
// the component's callback is responsible for actually starting/stopping a
// driver and wiring replaceTrack(). This keeps the default (no addon
// enabled) path at zero extra canvas/re-encode cost, exactly as the plan
// requires.

export type CompositorSource = "camera" | "screen";

export interface CompositorLayer {
  zIndex: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

interface SourceState {
  layers: Map<string, CompositorLayer>;
  onActiveChange?: (active: boolean) => void;
}

const sources: Record<CompositorSource, SourceState> = {
  camera: { layers: new Map() },
  screen: { layers: new Map() },
};

export function registerCompositorCallback(
  source: CompositorSource,
  onActiveChange: (active: boolean) => void,
): void {
  sources[source].onActiveChange = onActiveChange;
}

export function getActiveLayerCount(source: CompositorSource): number {
  return sources[source].layers.size;
}

export function registerLayer(source: CompositorSource, id: string, layer: CompositorLayer): void {
  const state = sources[source];
  const wasEmpty = state.layers.size === 0;
  state.layers.set(id, layer);
  if (wasEmpty) state.onActiveChange?.(true);
}

export function unregisterLayer(source: CompositorSource, id: string): void {
  const state = sources[source];
  if (!state.layers.has(id)) return;
  state.layers.delete(id);
  if (state.layers.size === 0) state.onActiveChange?.(false);
}

// Hidden <video> fed with the (post-processing, e.g. post-blur) camera
// track -- #8's PiP layer, drawn while compositing the SCREEN source, reads
// frames from this rather than owning a second camera subscription. Kept
// independent of whether the camera compositor itself is active, since PiP
// needs camera frames even when no camera-side layer is registered.
let cameraSourceEl: HTMLVideoElement | null = null;

export function setCameraSourceTrack(track: MediaStreamTrack | null): void {
  if (typeof document === "undefined") return;
  if (!cameraSourceEl) {
    cameraSourceEl = document.createElement("video");
    cameraSourceEl.muted = true;
    cameraSourceEl.playsInline = true;
    attachOffscreen(cameraSourceEl);
  }
  if (track) {
    cameraSourceEl.srcObject = new MediaStream([track]);
    cameraSourceEl.play().catch(() => {});
  } else {
    cameraSourceEl.srcObject = null;
  }
}

export function getCameraSourceElement(): HTMLVideoElement | null {
  return cameraSourceEl;
}

// Deliberately always a plain <canvas>, never OffscreenCanvas: confirmed
// live (TypeError: canvas.captureStream is not a function) that
// OffscreenCanvas has no captureStream() method in Chrome at all -- it's
// not a Safari-only gap, captureStream() only ever existed on
// HTMLCanvasElement. An unattached (never appended to the DOM) canvas
// element still renders and captures fine.
function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// A <video> element that is never inserted into the DOM decodes at a much
// lower, bursty rate in Chrome — confirmed live: a fully detached element
// driven by requestVideoFrameCallback delivered only ~4-5 real frames/sec
// into the compositor's canvas (measured via ffprobe on a recorded segment:
// 2647 frames over 591s = ~4.5fps, vs ~25fps for a raw, non-composited
// screen track recorded the same way), which is exactly why watermark/PiP/
// caption recordings looked choppy and under-bitrated even with a healthy
// bitrate setting — the encoder had almost nothing new to encode. Chrome
// deprioritizes decode work for video elements it knows will never actually
// be painted on screen; a real (if invisible) place in the render tree keeps
// full-rate decode. `display: none` also gets throttled in some browsers, so
// this uses an off-screen position instead, which stays "rendered" from the
// browser's perspective.
function attachOffscreen(el: HTMLVideoElement): void {
  el.style.position = "fixed";
  el.style.left = "-9999px";
  el.style.top = "0";
  el.style.width = "1px";
  el.style.height = "1px";
  el.style.opacity = "0";
  el.style.pointerEvents = "none";
  document.body.appendChild(el);
}

export interface CompositorDriver {
  readonly outputTrack: MediaStreamTrack;
  // Re-sources the draw loop from a different input track without
  // recreating the output track/canvas -- needed when #1's background blur
  // toggles, since that changes what `pub.track.mediaStreamTrack` resolves
  // to (blurred vs raw) while the compositor's own output track identity
  // must stay stable (the sender was already pointed at it; no need to
  // replaceTrack again on every upstream change).
  restart: (inputTrack: MediaStreamTrack) => Promise<void>;
  stop: () => void;
}

// NOT a LiveKit TrackProcessor / not attached via track.setProcessor() --
// deliberately bypasses the single-processor-slot mechanism, the same way
// micAudioGraph.ts bypasses it for audio via sender.replaceTrack() after
// Krisp. Why: setProcessor()'s hidden element is always attached to the
// track's RAW underlying MediaStreamTrack (confirmed by reading
// livekit-client's own source: `attachToElement(this._mediaStreamTrack,
// processorElement)`), never to a previously-set processor's output -- so
// calling setProcessor() twice on the same track (once for #1 blur, once
// for this compositor) doesn't stack them, the second call just replaces
// the first outright and reads raw video, silently dropping blur. Blur
// stays on setProcessor() (like Krisp); this compositor is driven manually
// on top of whatever `pub.track.mediaStreamTrack` currently resolves to
// (blurred or raw) and pushed to the sender directly, exactly mirroring
// the audio chain's Krisp(setProcessor) -> micAudioGraph(bypass) shape.
export async function startCompositorDriver(
  source: CompositorSource,
  inputTrack: MediaStreamTrack,
): Promise<CompositorDriver> {
  // A FRESH <video> element per attach()/restart(), never a reused one with
  // its srcObject reassigned -- matches livekit-client's own reference
  // pattern (LocalTrack.setProcessor creates `document.createElement(kind)`
  // fresh on every call, never reuses one across a processor swap).
  // Confirmed live: reusing one element and reassigning srcObject on
  // restart (e.g. toggling #1 background blur) left the draw loop ticking
  // normally by every diagnostic (no errors, correct layer count, correct
  // canvas size) yet the recorded output silently stopped reflecting new
  // layer draws from that point on -- a real browser-level quirk in how a
  // live <video>/<canvas>.captureStream() pipeline handles a source swap
  // under the hood, not a bug in this module's own drawing logic.
  let element: HTMLVideoElement | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let outputStream: MediaStream | null = null;
  let outputTrack: MediaStreamTrack | null = null;
  let rafHandle: number | null = null;
  let usingRvfc = false;
  let destroyed = false;
  // Bumped on every attach()/restart() - confirmed live (background blur
  // toggling silently killed the recorded watermark with zero error) that
  // reassigning element.srcObject invalidates the IN-FLIGHT
  // requestVideoFrameCallback chain without it ever firing again, so the
  // draw loop just stops. A stale callback tagged with an old generation
  // simply declines to reschedule itself instead of assuming rVFC survives
  // a srcObject swap either way - correct whether or not it actually does,
  // and also guards against two parallel chains ever coexisting if a stale
  // one DOES still fire once after a restart.
  let generation = 0;

  const drawOneFrame = () => {
    if (destroyed || !ctx || !canvas || !element) return;
    const w = canvas.width;
    const h = canvas.height;
    try {
      ctx.drawImage(element, 0, 0, w, h);
    } catch {
      // Element not ready for a frame yet (e.g. right after restart) --
      // skip this tick, next callback/rAF retries.
    }
    const layers = [...sources[source].layers.values()].sort((a, b) => a.zIndex - b.zIndex);
    for (const layer of layers) {
      try {
        layer.draw(ctx, w, h);
      } catch (err) {
        console.error(`[videoCompositor] layer draw failed for ${source}:`, err);
      }
    }
  };

  const scheduleFrame = (gen: number, forElement: HTMLVideoElement) => {
    const tick = () => {
      if (destroyed || gen !== generation) return; // stale chain -- let it die
      drawOneFrame();
      scheduleFrame(gen, forElement);
    };
    if (usingRvfc) {
      (forElement as any).requestVideoFrameCallback(tick);
    } else {
      rafHandle = requestAnimationFrame(tick);
    }
  };

  const attach = async (track: MediaStreamTrack) => {
    generation += 1;
    const myGeneration = generation;
    const oldElement = element;
    const newElement = document.createElement("video");
    newElement.muted = true;
    newElement.playsInline = true;
    newElement.srcObject = new MediaStream([track]);
    attachOffscreen(newElement);
    await newElement.play().catch(() => {});
    if (!newElement.videoWidth) {
      await new Promise<void>((resolve) => {
        const onLoaded = () => {
          newElement.removeEventListener("loadedmetadata", onLoaded);
          resolve();
        };
        newElement.addEventListener("loadedmetadata", onLoaded);
        setTimeout(resolve, 1000); // safety timeout -- never block forever
      });
    }
    element = newElement;
    if (oldElement) {
      oldElement.srcObject = null; // release the old track/element promptly
      oldElement.remove();
    }
    const settings = track.getSettings();
    const w = settings.width || newElement.videoWidth || 1280;
    const h = settings.height || newElement.videoHeight || 720;
    if (!canvas) {
      canvas = makeCanvas(w, h);
      ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      usingRvfc = typeof (newElement as any).requestVideoFrameCallback === "function";
      outputStream = canvas.captureStream(30);
      outputTrack = outputStream.getVideoTracks()[0];
    } else if (canvas.width !== w || canvas.height !== h) {
      // Setting .width/.height ALWAYS clears the canvas per spec, even to
      // the same value -- confirmed live as the actual root cause of the
      // recorded watermark vanishing on every restart() (e.g. toggling #1
      // background blur): every restart unconditionally re-ran this,
      // needlessly re-triggering the clear (and, worse, an already-live
      // canvas.captureStream() track can stop delivering frames cleanly
      // across a resize in some browsers) even when dimensions hadn't
      // actually changed, which was the common case (same camera
      // resolution before/after blur). Only touch it when the size is
      // genuinely different.
      canvas.width = w;
      canvas.height = h;
    }
    // Always (re)start a fresh chain for this generation, whether canvas
    // was newly created or just resized -- see the generation comment.
    scheduleFrame(myGeneration, newElement);
  };

  await attach(inputTrack);

  return {
    get outputTrack() {
      return outputTrack as MediaStreamTrack;
    },
    restart: async (track: MediaStreamTrack) => {
      await attach(track);
    },
    stop: () => {
      destroyed = true;
      if (rafHandle !== null) cancelAnimationFrame(rafHandle);
      outputStream?.getTracks().forEach((t) => t.stop());
      if (element) {
        element.srcObject = null;
        element.remove();
      }
    },
  };
}
