"use client";

import { useState } from "react";
import { useNotifications } from "@/lib/toast";
import { useDismissable } from "@/hooks/useDismissable";
import { Microphone1, Video } from "@tailgrids/icons";
import { MenuKebab1, XmarkCircle } from "@tailgrids/icons";
import { MicrophoneOff as IconMicrophoneOff, VideoOff as IconVideoOff, ScreenShareOff as IconScreenShareOff } from "@/components/icons/ClassroomIcons";
import { apiFetch } from "@/lib/portal";

/**
 * Teacher-only per-participant moderation controls (mute/unmute mic & cam,
 * stop screen-share, kick from the current session) - wired to the backend
 * endpoints in scheduling-service/recording-service, which revoke/restore
 * LiveKit publish permission (canPublishSources) rather than doing a one-shot
 * track mute the student's client could just toggle back on. Rendered
 * inside ParticipantTileItem's hover-reveal area via VerticalVideoLayout's
 * renderModerationActions prop.
 */
export function ParticipantModerationMenu({
    classId,
    targetUserId,
    token,
    participant,
    onActionComplete,
}: {
    classId: string;
    targetUserId: string;
    token: string;
    /** LiveKit RemoteParticipant - used to read live mic/cam/screen-share
     * state so the menu can show "Mute"/"Unmute" correctly. */
    participant?: any;
    onActionComplete?: () => void;
}) {
    const notifications = useNotifications();
    const [loading, setLoading] = useState<"mic" | "cam" | "screen" | "kick" | null>(null);
    const [open, setOpen] = useState(false);
    const menuRef = useDismissable<HTMLDivElement>(() => setOpen(false));

    const micOn = participant?.isMicrophoneEnabled ?? true;
    const camOn = participant?.isCameraEnabled ?? true;
    const screenOn = participant?.isScreenShareEnabled ?? false;

    const runAction = async (
        kind: "mic" | "cam" | "screen" | "kick",
        path: string,
        body: Record<string, boolean>,
        successMessage: string,
    ) => {
        setLoading(kind);
        try {
            await apiFetch(path, token, {
                method: "POST",
                body: JSON.stringify(body),
            });
            notifications.show({ title: "Done", message: successMessage, color: "teal" });
            onActionComplete?.();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(null);
            setOpen(false);
        }
    };

    const mutePath = `/teacher/classes/${classId}/participants/${targetUserId}/mute`;
    const itemClass = "w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-left hover:bg-slate-100 dark:hover:bg-slate-800";

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    setOpen((v) => !v);
                }}
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white"
            >
                {loading ? (
                    <span className="w-3 h-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
                ) : (
                    <MenuKebab1 size={14} />
                )}
            </button>
            {open && (
                <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 mt-1 w-[220px] rounded-xl shadow-lg border p-1.5 z-50 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                >
                    <p className="text-xs font-bold uppercase text-slate-500 px-2.5 py-1.5">Moderate participant</p>
                    <button
                        type="button"
                        className={itemClass}
                        onClick={() =>
                            runAction(
                                "mic",
                                mutePath,
                                { muteMic: micOn },
                                micOn ? "Muted their microphone." : "Restored their microphone.",
                            )
                        }
                    >
                        {micOn ? <IconMicrophoneOff size={14} /> : <Microphone1 size={14} />}
                        {micOn ? "Mute mic" : "Unmute mic"}
                    </button>
                    <button
                        type="button"
                        className={itemClass}
                        onClick={() =>
                            runAction(
                                "cam",
                                mutePath,
                                { muteCam: camOn },
                                camOn ? "Turned off their camera." : "Restored their camera.",
                            )
                        }
                    >
                        {camOn ? <IconVideoOff size={14} /> : <Video size={14} />}
                        {camOn ? "Mute camera" : "Unmute camera"}
                    </button>
                    {screenOn && (
                        <button
                            type="button"
                            className={itemClass}
                            onClick={() =>
                                runAction(
                                    "screen",
                                    mutePath,
                                    { muteScreen: true },
                                    "Stopped their screen share.",
                                )
                            }
                        >
                            <IconScreenShareOff size={14} />
                            Stop screen share
                        </button>
                    )}
                    <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                    <button
                        type="button"
                        className={`${itemClass} text-red-600`}
                        onClick={() =>
                            runAction(
                                "kick",
                                `/teacher/classes/${classId}/participants/${targetUserId}/kick`,
                                {},
                                "Removed them from this session.",
                            )
                        }
                    >
                        <XmarkCircle size={14} />
                        Remove from class
                    </button>
                </div>
            )}
        </div>
    );
}
