"use client";

import { useState } from "react";
import { Menu, ActionIcon, Loader } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
    IconDotsVertical,
    IconMicrophone,
    IconMicrophoneOff,
    IconVideo,
    IconVideoOff,
    IconScreenShareOff,
    IconUserX,
} from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";

/**
 * Teacher-only per-participant moderation controls (mute/unmute mic & cam,
 * stop screen-share, kick from the current session) — wired to the backend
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
    /** LiveKit RemoteParticipant — used to read live mic/cam/screen-share
     * state so the menu can show "Mute"/"Unmute" correctly. */
    participant?: any;
    onActionComplete?: () => void;
}) {
    const [loading, setLoading] = useState<"mic" | "cam" | "screen" | "kick" | null>(null);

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
        }
    };

    const mutePath = `/teacher/classes/${classId}/participants/${targetUserId}/mute`;

    return (
        <Menu position="bottom-end" withinPortal>
            <Menu.Target>
                <ActionIcon
                    variant="filled"
                    color="dark"
                    radius="xl"
                    size="sm"
                    onClick={(e) => e.stopPropagation()}
                >
                    {loading ? <Loader size={12} color="white" /> : <IconDotsVertical size={14} />}
                </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown onClick={(e) => e.stopPropagation()}>
                <Menu.Label>Moderate participant</Menu.Label>
                <Menu.Item
                    leftSection={micOn ? <IconMicrophoneOff size={14} /> : <IconMicrophone size={14} />}
                    onClick={() =>
                        runAction(
                            "mic",
                            mutePath,
                            { muteMic: micOn },
                            micOn ? "Muted their microphone." : "Restored their microphone.",
                        )
                    }
                >
                    {micOn ? "Mute mic" : "Unmute mic"}
                </Menu.Item>
                <Menu.Item
                    leftSection={camOn ? <IconVideoOff size={14} /> : <IconVideo size={14} />}
                    onClick={() =>
                        runAction(
                            "cam",
                            mutePath,
                            { muteCam: camOn },
                            camOn ? "Turned off their camera." : "Restored their camera.",
                        )
                    }
                >
                    {camOn ? "Mute camera" : "Unmute camera"}
                </Menu.Item>
                {screenOn && (
                    <Menu.Item
                        leftSection={<IconScreenShareOff size={14} />}
                        onClick={() =>
                            runAction(
                                "screen",
                                mutePath,
                                { muteScreen: true },
                                "Stopped their screen share.",
                            )
                        }
                    >
                        Stop screen share
                    </Menu.Item>
                )}
                <Menu.Divider />
                <Menu.Item
                    color="red"
                    leftSection={<IconUserX size={14} />}
                    onClick={() =>
                        runAction(
                            "kick",
                            `/teacher/classes/${classId}/participants/${targetUserId}/kick`,
                            {},
                            "Removed them from this session.",
                        )
                    }
                >
                    Remove from class
                </Menu.Item>
            </Menu.Dropdown>
        </Menu>
    );
}
