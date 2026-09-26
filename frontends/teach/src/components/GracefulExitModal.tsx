"use client";

import React, { useEffect, useState } from "react";
import { Check, InfoTriangle, Reload, Video, Microphone1, Volume1 } from "@tailgrids/icons";
import { OverlaySheet } from "@/components/ui/OverlaySheet";

export type ExitState = "IDLE" | "LEAVING" | "CONFIRMED";

export interface TrackProgressRow {
    identity: string;
    trackType: string; // 'camera' | 'microphone' | 'screen' | 'screen_audio'
    status: "queued" | "recording" | "uploading" | "confirmed" | "failed";
}

interface GracefulExitModalProps {
    exitState: ExitState;
    countdown: number; // seconds remaining in the expected-time estimate (informational only - never force-exits)
    pendingTracks: string[]; // e.g. ['camera', 'microphone'] - single-identity (LiveKit-mode) view
    isClassEnding?: boolean; // true when teacher ended class (not user's own leave)
    endedByAdmin?: boolean; // true when an admin force-terminated it, distinct attribution from a normal teacher end
    // Client-side recording mode only: live per-participant upload progress,
    // driven by clientRecorder.ts's local queue - when present, this replaces
    // the single-identity pendingTracks chip row with a per-track list, since
    // client mode can be waiting on several participants' tracks at once (the
    // teacher's own tab is the only thing recording/uploading anyone's media).
    tracks?: TrackProgressRow[];
}

// Exported so other live (non-modal) surfaces - e.g. TeacherClassroom's
// in-toolbar queue indicator - can render the same per-track shape
// consistently instead of re-deriving their own labels/icons.
export const TRACK_LABEL: Record<string, string> = {
    camera: "Camera",
    microphone: "Microphone",
    screen: "Screen share",
    screen_audio: "Screen audio",
};
export const TRACK_ICON: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
    camera: Video,
    microphone: Microphone1,
    screen: Video,
    screen_audio: Volume1,
};
export function shortIdentity(identity: string): string {
    // "<uuid>-teacher" / "<uuid>-student" -> "Teacher" / "Student #ab12"
    const isTeacher = identity.endsWith("-teacher");
    const raw = identity.replace(/-teacher$|-student$/, "");
    return isTeacher ? "Teacher (you)" : `Student #${raw.slice(0, 4)}`;
}

const EXIT_TIMEOUT_SEC = 90;

// Blocking sheet shown while a participant is leaving and waiting for their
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
    // label should claim - a failed track was never saved, so it shouldn't
    // read as if it were.
    const savedCount = tracks?.filter((t) => t.status === "confirmed").length ?? 0;
    const failedCount = tracks?.filter((t) => t.status === "failed").length ?? 0;
    const pendingCount = tracks?.filter((t) => t.status !== "confirmed" && t.status !== "failed").length ?? 0;
    const settledCount = savedCount + failedCount;
    const totalCount = tracks?.length ?? 0;

    const title = isConfirmed
        ? "Recording saved"
        : multiMode
          ? "Saving everyone's recording"
          : takingLonger
            ? "Still saving your recording"
            : isClassEnding
              ? endedByAdmin
                  ? "Class terminated by administrator"
                  : "Class has ended"
              : "Saving your recording";
    const body = isConfirmed
        ? "Your recording has been saved successfully. Leaving now."
        : multiMode
          ? "Your browser is uploading every participant's recording. Please do not close this tab until it finishes."
          : takingLonger
            ? "This is taking longer than usual, but you cannot leave until it is actually saved. Please do not close this tab."
            : isClassEnding
              ? endedByAdmin
                  ? "An administrator ended this class. Please wait while your recording is being saved."
                  : "Your teacher ended the class. Please wait while your recording is being saved."
              : "Please wait while your track recordings are being saved. Do not close this tab.";
    const accent = isConfirmed ? "#059669" : takingLonger ? "#CA8A04" : "#11224E";
    const trackName = (t: string) => (t === "camera" ? "Camera" : t === "microphone" ? "Microphone" : t === "screen" ? "Screen" : t);

    return (
        <OverlaySheet title={title}>
            <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                    {isConfirmed ? <Check size={20} /> : takingLonger ? <InfoTriangle size={20} /> : <Reload size={20} className="animate-spin" />}
                </span>
                <p className="text-sm text-slate-600 dark:text-slate-300">{body}</p>
            </div>

            {!isConfirmed && multiMode && (
                <section className="mt-6">
                    <div className="mb-1.5 flex justify-between text-xs text-slate-500">
                        <span>Progress</span>
                        <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                            {[
                                `${savedCount}/${totalCount} saved`,
                                failedCount > 0 ? `${failedCount} failed` : null,
                                pendingCount > 0 ? `${pendingCount} pending` : null,
                            ]
                                .filter(Boolean)
                                .join(", ")}
                        </span>
                    </div>
                    <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                            className="h-full rounded-full bg-[#11224E] dark:bg-[#F87B1B] transition-all duration-500 ease-out"
                            style={{ width: totalCount > 0 ? `${(settledCount / totalCount) * 100}%` : "0%" }}
                        />
                    </div>
                    <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {tracks!.map((t) => {
                            const Icon = TRACK_ICON[t.trackType] ?? Video;
                            const done = t.status === "confirmed";
                            const failed = t.status === "failed";
                            return (
                                <li key={`${t.identity}-${t.trackType}`} className="flex items-center gap-3 py-2.5">
                                    <Icon size={16} className="shrink-0 text-room-muted" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{shortIdentity(t.identity)}</p>
                                        <p className="truncate text-xs text-slate-500">{TRACK_LABEL[t.trackType] ?? t.trackType}</p>
                                    </div>
                                    {done ? (
                                        <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
                                            <Check size={14} /> Saved
                                        </span>
                                    ) : failed ? (
                                        <span className="flex items-center gap-1 text-xs font-semibold text-amber-600">
                                            <InfoTriangle size={14} /> Failed
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1.5 text-xs font-semibold capitalize text-[#11224E] dark:text-[#F87B1B]">
                                            <Reload size={13} className="animate-spin" />
                                            {t.status}
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}

            {!isConfirmed && !multiMode && pendingTracks.length > 0 && (
                <section className="mt-6">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Still uploading</h3>
                    <ul className="divide-y divide-slate-100 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {pendingTracks.map((track) => (
                            <li key={track} className="flex items-center justify-between py-2.5 text-sm text-slate-800 dark:text-slate-200">
                                {trackName(track)}
                                <span className="text-xs font-semibold text-amber-600">Saving</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {!isConfirmed && !multiMode && !takingLonger && (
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

            {!isConfirmed && !multiMode && takingLonger && <div className="mt-6 h-1.5 w-full rounded-full bg-amber-500" />}

            {isConfirmed && <p className="mt-6 text-xs text-slate-500">Redirecting{dots}</p>}
        </OverlaySheet>
    );
}
