"use client";

import React from "react";

interface AudioWaveformProps {
    isSpeaking: boolean;
    size?: "sm" | "md" | "lg";
    color?: string;
}

// Animated audio waveform bars - shown on a participant tile when they have
// mic enabled but camera off. Pulses when isSpeaking, quietly animates otherwise.
export default function AudioWaveform({
    isSpeaking,
    size = "md",
    color = "#0ea5e9",
}: AudioWaveformProps) {
    const barCounts = { sm: 3, md: 5, lg: 7 };
    const barCount = barCounts[size];
    const heights =
        size === "sm" ? [6, 10, 8] : [8, 14, 20, 14, 8, 12, 16];

    return (
        <div
            className="flex items-end gap-[3px]"
            style={{ height: size === "sm" ? 20 : size === "md" ? 28 : 36 }}
            aria-label="Audio active"
        >
            {Array.from({ length: barCount }).map((_, i) => {
                const baseHeight = heights[i % heights.length];
                const speakingHeight = baseHeight * (isSpeaking ? 2.2 : 1);
                const animDelay = `${(i * 0.12).toFixed(2)}s`;
                const animDuration = isSpeaking
                    ? `${0.5 + (i % 3) * 0.15}s`
                    : "1.4s";

                return (
                    <span
                        key={i}
                        style={
                            {
                                display: "inline-block",
                                width: size === "sm" ? 2 : 3,
                                height: `${baseHeight}px`,
                                background: color,
                                borderRadius: 2,
                                opacity: isSpeaking ? 1 : 0.55,
                                animation: `waveBar ${animDuration} ease-in-out ${animDelay} infinite alternate`,
                                transition: "opacity 0.3s ease",
                                transformOrigin: "bottom",
                                "--wave-height": `${speakingHeight}px`,
                            } as React.CSSProperties
                        }
                    />
                );
            })}
            <style>{`
        @keyframes waveBar {
          0%   { height: 4px; }
          100% { height: var(--wave-height, 14px); }
        }
      `}</style>
        </div>
    );
}
