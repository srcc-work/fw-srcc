"use client";

import React, { useEffect, useState } from "react";
import { Check, InfoTriangle, Reload } from "@tailgrids/icons";
import { OverlaySheet } from "@/components/ui/OverlaySheet";

export type ExitState = "IDLE" | "LEAVING" | "CONFIRMED";

interface GracefulExitModalProps {
    exitState: ExitState;
    countdown: number; // seconds remaining in the expected-time estimate (informational only - never force-exits)
    pendingTracks: string[]; // e.g. ['camera', 'microphone']
    isClassEnding?: boolean; // true when teacher ended class (not user's own leave)
    endedByAdmin?: boolean; // true when an admin force-terminated it, distinct attribution from a normal teacher end
}

const EXIT_TIMEOUT_SEC = 90;

// Full-screen overlay shown while a participant is leaving and waiting for their
// recording(s) to be confirmed saved. Genuinely blocks exit until confirmed -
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

    const title = isConfirmed
        ? "Recording saved"
        : takingLonger
          ? "Still saving your recording"
          : isClassEnding
            ? endedByAdmin
                ? "Class terminated by administrator"
                : "Class has ended"
            : "Saving your recording";
    const body = isConfirmed
        ? "Your recording has been saved successfully. Leaving now."
        : takingLonger
          ? "This is taking longer than usual, but you cannot leave until it is actually saved. Please do not close this tab."
          : isClassEnding
            ? endedByAdmin
                ? "An administrator ended this class. Please wait while your recording is being saved."
                : "Your teacher ended the class. Please wait while your recording is being saved."
            : "Please wait while your track recordings are being saved. Do not close this tab.";
    const trackLabel = (t: string) => (t === "camera" ? "Camera" : t === "microphone" ? "Microphone" : t === "screen" ? "Screen" : t);
    const accent = isConfirmed ? "#059669" : takingLonger ? "#CA8A04" : "#11224E";

    return (
        <OverlaySheet title={title}>
            <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                    {isConfirmed ? <Check size={20} /> : takingLonger ? <InfoTriangle size={20} /> : <Reload size={20} className="animate-spin" />}
                </span>
                <p className="text-sm text-slate-600 dark:text-slate-300">{body}</p>
            </div>

            {!isConfirmed && pendingTracks.length > 0 && (
                <section className="mt-6">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Still uploading</h3>
                    <ul className="divide-y divide-slate-100 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {pendingTracks.map((track) => (
                            <li key={track} className="flex items-center justify-between py-2.5 text-sm text-slate-800 dark:text-slate-200">
                                {trackLabel(track)}
                                <span className="text-xs font-semibold text-amber-600">Saving</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {!isConfirmed && !takingLonger && (
                <div className="mt-6">
                    <div className="mb-1.5 flex justify-between text-xs text-slate-500">
                        <span>Usually takes about</span>
                        <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">{countdown}s</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                            className="h-full rounded-full bg-[#11224E] dark:bg-[#F87B1B] transition-all duration-1000 ease-linear"
                            style={{ width: `${(countdown / EXIT_TIMEOUT_SEC) * 100}%` }}
                        />
                    </div>
                </div>
            )}

            {!isConfirmed && takingLonger && (
                <div className="mt-6 h-1.5 w-full rounded-full bg-amber-500" />
            )}

            {isConfirmed && <p className="mt-6 text-xs text-slate-500">Redirecting{dots}</p>}
        </OverlaySheet>
    );
}
