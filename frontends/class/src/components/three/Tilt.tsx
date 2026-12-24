"use client";

import type { CSSProperties, PointerEvent, ReactNode } from "react";

/** Leans a card towards the pointer. Off for touch and for reduced motion (see .tilt in globals.css). */
export function Tilt({ children, className = "", style, max = 5 }: { children: ReactNode; className?: string; style?: CSSProperties; max?: number }) {
    const move = (e: PointerEvent<HTMLDivElement>) => {
        if (e.pointerType !== "mouse") return;
        const el = e.currentTarget, r = el.getBoundingClientRect();
        el.style.setProperty("--ry", `${((e.clientX - r.left) / r.width - 0.5) * 2 * max}deg`);
        el.style.setProperty("--rx", `${(0.5 - (e.clientY - r.top) / r.height) * 2 * max}deg`);
    };
    const leave = (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.style.removeProperty("--rx"); e.currentTarget.style.removeProperty("--ry"); };
    return <div onPointerMove={move} onPointerLeave={leave} className={`tilt ${className}`} style={style}>{children}</div>;
}
