"use client";

import React, { useEffect, useState } from "react";
import { IconCheck, IconAlertTriangle, IconLoader2, IconVideo, IconMicrophone, IconDeviceDesktop, IconVolume } from "@tabler/icons-react";

export type ExitState = "IDLE" | "LEAVING" | "CONFIRMED";

export interface TrackProgressRow {
    identity: string;
    trackType: string; // 'camera' | 'microphone' | 'screen' | 'screen_audio'
    status: "queued" | "recording" | "uploading" | "confirmed" | "failed";
}

interface GracefulExitModalProps {
    exitState: ExitState;
    countdown: number; // seconds remaining in the expected-time estimate (informational only — never force-exits)
    pendingTracks: string[]; // e.g. ['camera', 'microphone'] — single-identity (LiveKit-mode) view
    isClassEnding?: boolean; // true when teacher ended class (not user's own leave)
    endedByAdmin?: boolean; // true when an admin force-terminated it, distinct attribution from a normal teacher end
    // Client-side recording mode only: live per-participant upload progress,
    // driven by clientRecorder.ts's local queue — when present, this replaces
    // the single-identity pendingTracks chip row with a per-track list, since
    // client mode can be waiting on several participants' tracks at once (the
    // teacher's own tab is the only thing recording/uploading anyone's media).
    tracks?: TrackProgressRow[];
}

// Exported so other live (non-modal) surfaces — e.g. TeacherClassroom's
// in-toolbar queue indicator — can render the same per-track shape
// consistently instead of re-deriving their own labels/icons.
export const TRACK_LABEL: Record<string, string> = {
    camera: "Camera",
    microphone: "Microphone",
    screen: "Screen share",
    screen_audio: "Screen audio",
};
export const TRACK_ICON: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    camera: IconVideo,
    microphone: IconMicrophone,
    screen: IconDeviceDesktop,
    screen_audio: IconVolume,
};
export function shortIdentity(identity: string): string {
    // "<uuid>-teacher" / "<uuid>-student" -> "Teacher" / "Student #ab12"
    const isTeacher = identity.endsWith("-teacher");
    const raw = identity.replace(/-teacher$|-student$/, "");
    return isTeacher ? "Teacher (you)" : `Student #${raw.slice(0, 4)}`;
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
    tracks,
}: GracefulExitModalProps) {
    const [dots, setDots] = useState("");
    const multiMode = Array.isArray(tracks);

    useEffect(() => {
        if (exitState !== "LEAVING") return;
        const interval = setInterval(() => {
            setDots((d) => (d.length >= 3 ? "" : d + "."));
        }, 500);
        return () => clearInterval(interval);
    }, [exitState]);

    if (exitState === "IDLE") return null;

    const isConfirmed = exitState === "CONFIRMED";
    const takingLonger = !multiMode && !isConfirmed && countdown <= 0;
    // "Settled" (confirmed or failed) is what actually unblocks exit and
    // drives the progress bar; "saved" is confirmed-only and is what the
    // label should claim — a failed track was never saved, so it shouldn't
    // read as if it were.
    const savedCount = tracks?.filter((t) => t.status === "confirmed").length ?? 0;
    const failedCount = tracks?.filter((t) => t.status === "failed").length ?? 0;
    const pendingCount = tracks?.filter((t) => t.status !== "confirmed" && t.status !== "failed").length ?? 0;
    const settledCount = savedCount + failedCount;
    const totalCount = tracks?.length ?? 0;

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className={`bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl w-full mx-4 text-center flex flex-col items-center gap-5 border border-slate-200 dark:border-slate-700 ${multiMode ? "max-w-md" : "max-w-sm"}`}>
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
                    <div className="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center">
                        <IconLoader2
                            size={32}
                            className="text-indigo-500 animate-spin"
                        />
                    </div>
                )}

                <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {isConfirmed
                            ? "Recording Saved!"
                            : multiMode
                              ? "Saving everyone's recording…"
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
                            : multiMode
                              ? "Your browser is uploading every participant's recording. Please don't close this tab until it finishes."
                              : takingLonger
                                ? "This is taking longer than usual, but we won't let you leave until it's actually saved. Please don't close this tab."
                                : isClassEnding
                                  ? endedByAdmin
                                      ? "An administrator ended this class. Please wait while your recording is being saved."
                                      : "Your teacher ended the class. Please wait while your recording is being saved."
                                  : "Please wait while your track recordings are being saved. Do not close this tab."}
                    </p>
                </div>

                {!isConfirmed && multiMode && (
                    <div className="w-full">
                        <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                            <span>Progress</span>
                            <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                {[
                                    `${savedCount}/${totalCount} success`,
                                    failedCount > 0 ? `${failedCount} failed` : null,
                                    pendingCount > 0 ? `${pendingCount} pending` : null,
                                ].filter(Boolean).join(", ")}
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden mb-4">
                            <div
                                className="h-full bg-indigo-500 rounded-full transition-all duration-500 ease-out"
                                style={{ width: totalCount > 0 ? `${(settledCount / totalCount) * 100}%` : "0%" }}
                            />
                        </div>
                        <div className="w-full max-h-64 overflow-y-auto flex flex-col gap-1.5 text-left">
                            {tracks!.map((t) => {
                                const Icon = TRACK_ICON[t.trackType] ?? IconVideo;
                                const done = t.status === "confirmed";
                                const failed = t.status === "failed";
                                return (
                                    <div
                                        key={`${t.identity}-${t.trackType}`}
                                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                                    >
                                        <Icon size={16} className="text-slate-400 shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                                                {shortIdentity(t.identity)}
                                            </p>
                                            <p className="text-[11px] text-slate-400 truncate">
                                                {TRACK_LABEL[t.trackType] ?? t.trackType}
                                            </p>
                                        </div>
                                        {done ? (
                                            <IconCheck size={16} className="text-emerald-500 shrink-0" />
                                        ) : failed ? (
                                            <IconAlertTriangle size={16} className="text-amber-500 shrink-0" />
                                        ) : (
                                            <span className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-500 shrink-0 capitalize">
                                                <IconLoader2 size={13} className="animate-spin" />
                                                {t.status}
                                            </span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {!isConfirmed && !multiMode && pendingTracks.length > 0 && (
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

                {!isConfirmed && !multiMode && !takingLonger && (
                    <div className="w-full">
                        <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                            <span>Usually takes about</span>
                            <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                {countdown}s
                            </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-indigo-500 rounded-full transition-all duration-1000 ease-linear"
                                style={{
                                    width: `${(countdown / EXIT_TIMEOUT_SEC) * 100}%`,
                                }}
                            />
                        </div>
                    </div>
                )}

                {!isConfirmed && !multiMode && takingLonger && (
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
