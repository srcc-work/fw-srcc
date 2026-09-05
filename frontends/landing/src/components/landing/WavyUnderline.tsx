"use client";

/**
 * Small hand-drawn-style underline accent, dropped under one emphasized
 * headline word. Uses `coral` — tokens.ts's existing sparingly-used "human
 * moment" accent, already reserved for exactly this kind of small touch, so
 * no new color is introduced.
 */
export function WavyUnderline({ width = 240 }: { width?: number }) {
    return (
        <svg
            width={width}
            height="8"
            viewBox="0 0 240 8"
            fill="none"
            preserveAspectRatio="none"
            className="absolute -bottom-1 left-0 w-full pointer-events-none"
            aria-hidden
        >
            <path
                d="M2 5 Q60 1 120 4.5 T238 4"
                stroke="var(--mantine-color-coral-4)"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
            />
        </svg>
    );
}
