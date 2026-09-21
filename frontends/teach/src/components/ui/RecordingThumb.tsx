"use client";

import { resolveChartColor } from "@/lib/chartColors";

// Lightweight decorative SVG standing in for a real video thumbnail - an
// abstract waveform + node-mesh motif (no raster asset, no new dependency).
// Deterministic per-recording variation via a simple seeded bar pattern so a
// grid of cards doesn't all render an identical waveform.
const BAR_SETS: number[][] = [
    [18, 34, 22, 44, 30, 38, 50, 26, 46, 20, 36, 28],
    [24, 40, 30, 20, 48, 32, 22, 42, 28, 36, 18, 44],
    [30, 20, 44, 28, 36, 18, 40, 24, 32, 46, 22, 34],
];

function seedFromString(s: string) {
    let hash = 0;
    for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    return hash;
}

export function RecordingThumb({
    accent = "ocean",
    seed = "",
}: {
    accent?: string;
    seed?: string;
}) {
    const bars = BAR_SETS[seedFromString(seed) % BAR_SETS.length];

    return (
        <svg
            viewBox="0 0 200 100"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full"
            aria-hidden="true"
        >
            <rect width="200" height="100" fill={resolveChartColor(`${accent}.0`)} />

            <g opacity="0.4" stroke={resolveChartColor(`${accent}.4`)} strokeWidth="0.6">
                <circle cx="26" cy="28" r="2" fill={resolveChartColor(`${accent}.4`)} />
                <circle cx="48" cy="18" r="1.4" fill={resolveChartColor(`${accent}.4`)} />
                <circle cx="40" cy="42" r="1.4" fill={resolveChartColor(`${accent}.4`)} />
                <circle cx="16" cy="50" r="1.2" fill={resolveChartColor(`${accent}.4`)} />
                <line x1="26" y1="28" x2="48" y2="18" />
                <line x1="26" y1="28" x2="40" y2="42" />
                <line x1="26" y1="28" x2="16" y2="50" />
                <line x1="48" y1="18" x2="40" y2="42" />
            </g>

            <path
                d="M95 55 Q 115 25 135 55 T 175 55"
                fill="none"
                stroke={resolveChartColor(`${accent}.6`)}
                strokeWidth="1.5"
                opacity="0.45"
            />

            <g fill={resolveChartColor(`${accent}.5`)} opacity="0.6">
                {bars.map((h, i) => (
                    <rect key={i} x={100 + i * 7.5} y={72 - h / 2} width="4" rx="2" height={h} />
                ))}
            </g>
        </svg>
    );
}
