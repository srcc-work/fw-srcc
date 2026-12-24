"use client";

import { useEffect, useRef, useState } from "react";

const SPLIT = /^(\D*)(\d[\d,]*(?:\.\d+)?)(\D*)$/;

/** Counts from the old figure to the new one. Text with no single figure in it is shown as it is. */
export function AnimatedNumber({ value }: { value: string | number }) {
    const text = String(value);
    const parts = text.match(SPLIT);
    const target = parts ? Number(parts[2].replace(/,/g, "")) : null;
    const from = useRef(0);
    const [shown, setShown] = useState<number | null>(null);

    useEffect(() => {
        if (target === null) return;
        const start = from.current;
        from.current = target;
        if (start === target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(null);
        let frame = 0;
        const began = performance.now();
        const step = (now: number) => {
            const p = Math.min(1, (now - began) / 700);
            setShown(p === 1 ? null : start + (target - start) * (1 - Math.pow(1 - p, 3)));
            if (p < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [target]);

    if (!parts || shown === null) return <>{text}</>;
    const decimals = parts[2].split(".")[1]?.length ?? 0;
    return <>{parts[1]}{shown.toLocaleString(parts[2].includes(",") || shown >= 1000 ? "en-IN" : "en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{parts[3]}</>;
}
