"use client";
import { useEffect, useRef, useState } from "react";

/** Live camera view. Calls onReady with the video once pictures are arriving, and stops the camera on close. */
export function CameraView({ onReady, facing = "environment" }: { onReady: (video: HTMLVideoElement) => void; facing?: "environment" | "user" }) {
    const ref = useRef<HTMLVideoElement>(null);
    const ready = useRef(onReady);
    const [error, setError] = useState("");
    useEffect(() => { ready.current = onReady; });
    useEffect(() => {
        let stream: MediaStream | null = null, closed = false;
        (async () => {
            try {
                if (!navigator.mediaDevices) throw new Error("insecure");
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false });
                if (closed || !ref.current) return stream.getTracks().forEach((t) => t.stop());
                ref.current.srcObject = stream;
                await ref.current.play();
                if (!closed && ref.current) ready.current(ref.current);
            } catch (err: any) {
                if (!closed) setError(err?.name === "NotAllowedError" ? "Camera access is blocked. Allow the camera for this site in your browser settings, then open this again." : "No camera could be opened on this device.");
            }
        })();
        return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()); };
    }, [facing]);
    return error ? <p role="alert" className="rounded-xl border border-slate-200 p-5 text-sm dark:border-slate-700">{error}</p>
        : <video ref={ref} muted playsInline className="aspect-video w-full rounded-xl bg-slate-900 object-cover" />;
}
