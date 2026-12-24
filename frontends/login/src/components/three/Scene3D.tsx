"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneKind } from "./scene";

/**
 * Decorative 3D scene (identical in every app). three.js is fetched only once the
 * scene is on screen, drawing stops when it is out of view or the tab is hidden, and
 * people who ask for less motion get a still picture. Without WebGL it stays empty.
 */
export function Scene3D({ kind, className = "" }: { kind: SceneKind; className?: string }) {
    const box = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        const host = box.current!;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let scene: ReturnType<typeof import("./scene").createScene> | null = null;
        let frame = 0, clock = 0, last = 0, visible = false, loading = false, closed = false;

        const tick = (now: number) => {
            clock += Math.min(0.05, (now - last) / 1000);
            last = now;
            scene!.draw(clock);
            frame = requestAnimationFrame(tick);
        };
        const run = () => {
            cancelAnimationFrame(frame);
            if (!scene || !visible || document.hidden) return;
            if (still) return scene.draw(4);
            last = performance.now();
            frame = requestAnimationFrame(tick);
        };
        const fit = () => { scene?.resize(host.clientWidth, host.clientHeight); if (still) scene?.draw(4); };
        const load = async () => {
            if (loading) return;
            loading = true;
            try {
                const { createScene } = await import("./scene");
                if (closed) return;
                scene = createScene(canvas.current!, kind);
                fit();
                setReady(true);
                run();
            } catch { /* no WebGL: the layout works without the picture */ }
        };
        const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) load(); run(); });
        const sized = new ResizeObserver(fit);
        const aim = (e: PointerEvent) => scene?.aim((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
        seen.observe(host);
        sized.observe(host);
        document.addEventListener("visibilitychange", run);
        if (!still) window.addEventListener("pointermove", aim, { passive: true });
        return () => {
            closed = true;
            cancelAnimationFrame(frame);
            seen.disconnect();
            sized.disconnect();
            document.removeEventListener("visibilitychange", run);
            window.removeEventListener("pointermove", aim);
            scene?.dispose();
        };
    }, [kind]);

    return (
        <div ref={box} aria-hidden className={`relative overflow-hidden ${className}`}>
            <canvas ref={canvas} className={`absolute inset-0 h-full w-full transition-opacity duration-700 motion-reduce:transition-none ${ready ? "opacity-100" : "opacity-0"}`} />
        </div>
    );
}
