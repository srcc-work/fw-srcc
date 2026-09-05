"use client";

import React, { useEffect, useState } from "react";
import { IconCheck, IconAlertTriangle, IconLoader2 } from "@tabler/icons-react";

export type ExitState = "IDLE" | "LEAVING" | "CONFIRMED";

interface GracefulExitModalProps {
    exitState: ExitState;
    countdown: number; // seconds remaining in the expected-time estimate (informational only — never force-exits)
    pendingTracks: string[]; // e.g. ['camera', 'microphone']
    isClassEnding?: boolean; // true when teacher ended class (not user's own leave)
    endedByAdmin?: boolean; // true when an admin force-terminated it, distinct attribution from a normal teacher end
}

const EXIT_TIMEOUT_SEC = 90;

// Full-screen overlay shown while a participant is leaving and waiting for their
// recording(s) to be confirmed saved. Genuinely blocks exit until confirmed —
// there's no timeout-based auto-exit; the recording must actually be saved. The
// only way out before that is closing the tab outright (reported as an unclean
// exit via the beforeunload handler in the parent component).
export default function GracefulExitModal({
    exitState,
    countdown,
    pendingTracks,
    isClassEnding = false,
    endedByAdmin = false,
}: GracefulExitModalProps) {
    const [dots, setDots] = useState("");

    useEffect(() => {
        if (exitState !== "LEAVING") return;
        const interval = setInterval(() => {
            setDots((d) => (d.length >= 3 ? "" : d + "."));
        }, 500);
        return () => clearInterval(interval);
    }, [exitState]);

    if (exitState === "IDLE") return null;

    const isConfirmed = exitState === "CONFIRMED";
    const takingLonger = !isConfirmed && countdown <= 0;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl max-w-sm w-full mx-4 text-center flex flex-col items-center gap-5 border border-slate-200 dark:border-slate-700">
                {isConfirmed ? (
                    <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                        <IconCheck
                            size={32}
                            stroke={2.5}
                            className="text-emerald-600 dark:text-emerald-400"
                        />
                    </div>
                ) : takingLonger ? (
                    <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
                        <IconAlertTriangle
                            size={32}
                            className="text-amber-600 dark:text-amber-400"
                        />
                    </div>
                ) : (
                    <div className="w-16 h-16 rounded-full bg-sky-100 dark:bg-sky-900/40 flex items-center justify-center">
                        <IconLoader2
                            size={32}
                            className="text-sky-500 animate-spin"
                        />
                    </div>
                )}

                <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {isConfirmed
                            ? "Recording Saved!"
                            : takingLonger
                              ? "Still saving your recording…"
                              : isClassEnding
                                ? endedByAdmin
                                    ? "Class terminated by administrator"
                                    : "Class has ended"
                                : "Saving your recording…"}
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {isConfirmed
                            ? "Your recording has been saved successfully. Leaving now…"
                            : takingLonger
                              ? "This is taking longer than usual, but we won't let you leave until it's actually saved. Please don't close this tab."
                              : isClassEnding
                                ? endedByAdmin
                                    ? "An administrator ended this class. Please wait while your recording is being saved."
                                    : "Your teacher ended the class. Please wait while your recording is being saved."
                                : "Please wait while your track recordings are being saved. Do not close this tab."}
                    </p>
                </div>

                {!isConfirmed && pendingTracks.length > 0 && (
                    <div className="flex flex-wrap gap-2 justify-center">
                        {pendingTracks.map((track) => (
                            <span
                                key={track}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse inline-block" />
                                {track === "camera"
                                    ? "Camera"
                                    : track === "microphone"
                                      ? "Microphone"
                                      : track === "screen"
                                        ? "Screen"
                                        : track}
                            </span>
                        ))}
                    </div>
                )}

                {!isConfirmed && !takingLonger && (
                    <div className="w-full">
                        <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                            <span>Usually takes about</span>
                            <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                {countdown}s
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-sky-500 rounded-full transition-all duration-1000 ease-linear"
                                style={{
                                    width: `${(countdown / EXIT_TIMEOUT_SEC) * 100}%`,
                                }}
                            />
                        </div>
                    </div>
                )}

                {!isConfirmed && takingLonger && (
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full w-full bg-amber-400 animate-pulse rounded-full" />
                    </div>
                )}

                {isConfirmed && (
                    <p className="text-xs text-slate-400">Redirecting{dots}</p>
                )}
            </div>
        </div>
    );
}
