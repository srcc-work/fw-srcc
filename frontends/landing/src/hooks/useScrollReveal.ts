"use client";

import { useRef } from "react";
import { useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useMediaQuery } from "@mantine/hooks";
import { useScrollContainerRef } from "@/components/landing/ScrollContainerContext";

// Tier A — one-shot reveal variants shared by every section. `once: true` in
// the `viewport` prop each caller passes is what keeps this cheap (fires,
// then unsubscribes) — these objects only define the animation shape.
export const fadeUp = {
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
};

export const splitLeft = {
    initial: { opacity: 0, x: -32 },
    animate: { opacity: 1, x: 0 },
};

export const splitRight = {
    initial: { opacity: 0, x: 32 },
    animate: { opacity: 1, x: 0 },
};

export const staggerContainer = {
    initial: {},
    animate: { transition: { staggerChildren: 0.08 } },
};

export const staggerItem = {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
};

// prefers-reduced-motion, in one place — Tier B callers use `reduced` to
// return a static value instead of a scroll-linked one; Tier A callers use it
// to drop the `y`/`x` offset and shorten the transition to a near-instant fade.
export function useMotionPrefs() {
    const reduced = useReducedMotion();
    return { reduced: !!reduced };
}

// Tier B — the raw 0..1 scroll progress for one section, already neutralized
// (pinned at 0) when the user prefers reduced motion or the viewport is below
// `md`, so every derived useTransform naturally goes inert too. `target`
// should be the section's own ref so useScroll's internal IntersectionObserver
// bounds the work to roughly one viewport around that section — not a
// page-wide scroll listener. Call this once per section and derive multiple
// useTransform values from it (cheaper than one useScroll per layer).
export function useSectionScrollProgress(
    target: React.RefObject<HTMLElement | null>,
    offset: [string, string] = ["start end", "end start"],
): { progress: MotionValue<number>; neutral: boolean } {
    const { reduced } = useMotionPrefs();
    const isMobile = useMediaQuery("(max-width: 62em)"); // Mantine `md` breakpoint
    // LandingShell's <main> is the real scrolling element (see
    // ScrollContainerContext.tsx), not window — must track scroll progress
    // against it, not the document, or these values never change at all.
    const containerRef = useScrollContainerRef();
    const { scrollYProgress } = useScroll({
        target: target as React.RefObject<HTMLElement>,
        container: (containerRef as React.RefObject<HTMLElement>) || undefined,
        offset: offset as any,
    });
    return { progress: scrollYProgress, neutral: reduced || isMobile };
}

// Convenience wrapper over useSectionScrollProgress for the common case of one
// section, one background/decorative layer, mapping the full 0..1 scroll
// range to `range`. Neutralizes to a fixed value under the same conditions.
export function useSectionParallax(
    target: React.RefObject<HTMLElement | null>,
    range: [number, number],
    offset: [string, string] = ["start end", "end start"],
): MotionValue<number> {
    const { progress, neutral } = useSectionScrollProgress(target, offset);
    return useTransform(progress, [0, 1], neutral ? [range[0], range[0]] : range);
}

export function useSectionRef<T extends HTMLElement = HTMLDivElement>() {
    return useRef<T>(null);
}
