"use client";

// Only the parts used here. The package's own types bring in old browser
// definitions that clash with the classroom code.
interface Human {
    load(): Promise<void>;
    warmup(): Promise<unknown>;
    detect(video: HTMLVideoElement): Promise<{ face: { score: number; embedding?: number[]; box: [number, number, number, number] }[] }>;
}

// Runs entirely in this browser. Pictures from the camera are never uploaded: only
// the list of numbers describing each face is sent.
let loading: Promise<Human> | null = null;

export function loadFaceReader(): Promise<Human> {
    loading ??= (async () => {
        // Served from public/ (scripts/copy-face-models.mjs): the package's Node build breaks server bundling.
        const url = "/face-models/human.esm.js";
        const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url);
        const human: Human = new mod.Human({
            backend: "webgl", modelBasePath: "/face-models/", debug: false, cacheSensitivity: 0,
            face: { enabled: true, detector: { rotation: true, maxDetected: 12, minConfidence: 0.5 }, mesh: { enabled: true }, attention: { enabled: false }, iris: { enabled: false }, emotion: { enabled: false }, antispoof: { enabled: false }, liveness: { enabled: false }, description: { enabled: true } },
            body: { enabled: false }, hand: { enabled: false }, object: { enabled: false }, gesture: { enabled: false }, segmentation: { enabled: false },
        });
        await human.load();
        await human.warmup();
        return human;
    })().catch((err) => { loading = null; throw err; });
    return loading;
}

export interface SeenFace { descriptor: number[]; width: number }

/** Clear faces in the current camera frame. */
export async function readFaces(video: HTMLVideoElement): Promise<SeenFace[]> {
    const human = await loadFaceReader();
    const result = await human.detect(video);
    return result.face.filter((f) => f.score >= 0.6 && f.embedding?.length === 1024 && f.box[2] >= 60).map((f) => ({ descriptor: f.embedding!.map((n) => Math.round(n * 1e4) / 1e4), width: f.box[2] }));
}
