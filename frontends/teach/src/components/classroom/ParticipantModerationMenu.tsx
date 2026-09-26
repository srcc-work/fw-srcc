"use client";

import { useState } from "react";
import { useNotifications } from "@/lib/toast";
import { Microphone1, Video, XmarkCircle } from "@tailgrids/icons";
import { MicrophoneOff as IconMicrophoneOff, VideoOff as IconVideoOff, ScreenShareOff as IconScreenShareOff } from "@/components/icons/ClassroomIcons";
import { apiFetch } from "@/lib/portal";

type Kind = "mic" | "cam" | "screen" | "kick";

const BTN =
    "inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] disabled:opacity-50";

/**
 * Teacher-only per-participant moderation controls (mute/unmute mic & cam,
 * stop screen-share, remove from the current session) - wired to the backend
 * endpoints in scheduling-service/recording-service, which revoke/restore
 * LiveKit publish permission (canPublishSources) rather than doing a one-shot
 * track mute the student's client could just toggle back on.
 *
 * Rendered as an inline control cluster in the People row (renderModerationActions
 * prop of VerticalVideoLayout): each button shows the live state directly, and
 * removal needs a second, explicit confirmation so it can't be hit by accident.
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
     * state so each control can show its current on/off state. */
    participant?: any;
    onActionComplete?: () => void;
}) {
    const notifications = useNotifications();
    const [loading, setLoading] = useState<Kind | null>(null);
    const [confirmingKick, setConfirmingKick] = useState(false);

    const micOn = participant?.isMicrophoneEnabled ?? true;
    const camOn = participant?.isCameraEnabled ?? true;
    const screenOn = participant?.isScreenShareEnabled ?? false;

    const runAction = async (kind: Kind, path: string, body: Record<string, boolean>, successMessage: string) => {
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
            setConfirmingKick(false);
        }
    };

    const mutePath = `/teacher/classes/${classId}/participants/${targetUserId}/mute`;
    const idle = "border-room-line text-room-muted hover:border-white hover:text-room-fg";
    const off = "border-red-600 bg-red-600 text-white";

    if (confirmingKick) {
        return (
            <div className="flex items-center gap-1 rounded-md border border-red-600 px-1.5 py-0.5" role="group" aria-label="Confirm removal">
                <span className="text-[11px] font-semibold text-red-400">Remove?</span>
                <button
                    type="button"
                    disabled={loading === "kick"}
                    onClick={() =>
                        runAction("kick", `/teacher/classes/${classId}/participants/${targetUserId}/kick`, {}, "Removed them from this session.")
                    }
                    className="rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white disabled:opacity-50"
                >
                    {loading === "kick" ? "..." : "Yes"}
                </button>
                <button
                    type="button"
                    onClick={() => setConfirmingKick(false)}
                    className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-room-muted hover:text-room-fg"
                >
                    No
                </button>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-1" role="group" aria-label="Moderate participant">
            <button
                type="button"
                disabled={loading !== null}
                aria-pressed={!micOn}
                aria-label={micOn ? "Mute their microphone" : "Restore their microphone"}
                title={micOn ? "Mute their microphone" : "Restore their microphone"}
                onClick={() => runAction("mic", mutePath, { muteMic: micOn }, micOn ? "Muted their microphone." : "Restored their microphone.")}
                className={`${BTN} ${micOn ? idle : off}`}
            >
                {micOn ? <Microphone1 size={14} /> : <IconMicrophoneOff size={14} />}
            </button>
            <button
                type="button"
                disabled={loading !== null}
                aria-pressed={!camOn}
                aria-label={camOn ? "Turn off their camera" : "Restore their camera"}
                title={camOn ? "Turn off their camera" : "Restore their camera"}
                onClick={() => runAction("cam", mutePath, { muteCam: camOn }, camOn ? "Turned off their camera." : "Restored their camera.")}
                className={`${BTN} ${camOn ? idle : off}`}
            >
                {camOn ? <Video size={14} /> : <IconVideoOff size={14} />}
            </button>
            {screenOn && (
                <button
                    type="button"
                    disabled={loading !== null}
                    aria-label="Stop their screen share"
                    title="Stop their screen share"
                    onClick={() => runAction("screen", mutePath, { muteScreen: true }, "Stopped their screen share.")}
                    className={`${BTN} ${idle}`}
                >
                    <IconScreenShareOff size={14} />
                </button>
            )}
            <button
                type="button"
                disabled={loading !== null}
                aria-label="Remove from class"
                title="Remove from class"
                onClick={() => setConfirmingKick(true)}
                className={`${BTN} border-room-line text-red-400 hover:border-red-600 hover:bg-red-600 hover:text-white`}
            >
                <XmarkCircle size={14} />
            </button>
        </div>
    );
}
