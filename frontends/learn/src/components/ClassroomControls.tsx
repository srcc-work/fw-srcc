"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { notifications } from "@mantine/notifications";
import { Text, Menu } from "@mantine/core";
import {
    IconMicrophone,
    IconMicrophoneOff,
    IconVideo,
    IconVideoOff,
    IconDeviceDesktop,
    IconDeviceDesktopOff,
    IconPhoneOff,
    IconSparkles,
    IconCheck,
} from "@tabler/icons-react";
const Sparkles = (p: any) => <IconSparkles {...p} />;
const Mic = (p: any) => <IconMicrophone {...p} />;
const MicOff = (p: any) => <IconMicrophoneOff {...p} />;
const Video = (p: any) => <IconVideo {...p} />;
const VideoOff = (p: any) => <IconVideoOff {...p} />;
const Monitor = (p: any) => <IconDeviceDesktop {...p} />;
const MonitorOff = (p: any) => <IconDeviceDesktopOff {...p} />;
const PhoneOff = (p: any) => <IconPhoneOff {...p} />;

interface ClassroomControlsProps {
    screenShareEnabled?: boolean;
    onLeave: () => void; // Required — parent manages graceful exit
    // While set, Leave is disabled — used so nobody can leave before their own
    // camera/mic has even had a turn in the recording queue.
    leaveDisabledReason?: string | null;
    // Video compositor addon toggles (#7 watermark, #8 webcam PiP on
    // screen-share, #10 live captions) — mirrors host's ClassroomControls;
    // students can also have a camera (and screen-share, when the class
    // allows it) on, so they get the same Effects menu. Purely
    // presentational here; all actual layer register/unregister logic
    // lives in the parent (StudentClassroom.tsx).
    effects?: { watermark: boolean; pip: boolean; captions: boolean };
    onToggleEffect?: (key: "watermark" | "pip" | "captions") => void;
    // #1 background blur — separate from `effects` since it's setProcessor()-
    // based (like Krisp), not a compositor layer.
    blurOn?: boolean;
    onToggleBlur?: () => void;
}

export default function ClassroomControls({
    screenShareEnabled = true,
    onLeave,
    leaveDisabledReason = null,
    effects = { watermark: false, pip: false, captions: false },
    onToggleEffect,
    blurOn = false,
    onToggleBlur,
}: ClassroomControlsProps) {
    const { localParticipant } = useLocalParticipant();
    const [captionsSupported] = useState(
        () =>
            typeof window !== "undefined" &&
            !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition),
    );

    const [micOn, setMicOn] = useState(false);
    const [camOn, setCamOn] = useState(false);
    const [screenOn, setScreenOn] = useState(false);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMicOn(localParticipant.isMicrophoneEnabled);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCamOn(localParticipant.isCameraEnabled);
    }, [
        localParticipant.isMicrophoneEnabled,
        localParticipant.isCameraEnabled,
    ]);

    // A teacher's forced mute revokes LiveKit publish permission for that
    // source server-side (see recording-service /api/mute-participant), so a
    // re-enable attempt here is rejected by the server rather than silently
    // succeeding — surface that instead of leaving the button inert.
    const toggleMic = async () => {
        try {
            await localParticipant.setMicrophoneEnabled(!micOn);
            setMicOn(!micOn);
        } catch {
            notifications.show({
                title: "Blocked by teacher",
                message: "Your microphone has been muted by the teacher.",
                color: "red",
            });
        }
    };
    const toggleCam = async () => {
        try {
            await localParticipant.setCameraEnabled(!camOn);
            setCamOn(!camOn);
        } catch {
            notifications.show({
                title: "Blocked by teacher",
                message: "Your camera has been turned off by the teacher.",
                color: "red",
            });
        }
    };
    const toggleScreen = async () => {
        if (screenOn) {
            await localParticipant.setScreenShareEnabled(false);
            setScreenOn(false);
        } else {
            try {
                await localParticipant.setScreenShareEnabled(true);
                setScreenOn(true);
            } catch {
                setScreenOn(false);
                notifications.show({
                    title: "Blocked by teacher",
                    message: "Screen sharing has been disabled by the teacher.",
                    color: "red",
                });
            }
        }
    };
    const handleLeave = () => {
        onLeave();
    };

    // Active (on) state uses a solid, saturated fill — same visual weight as
    // the danger/Leave button below — instead of the previous pale sky-50
    // tint, which read as barely different from the "off" gray state and
    // made it hard to tell mic/cam were actually on at a glance.
    // Compact by default: icon-only below sm, icon+label from sm up.
    const btn = (isOn: boolean, danger = false) =>
        `flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none
    ${
        danger
            ? "bg-red-500 hover:bg-red-600 text-white shadow-md shadow-red-500/25"
            : isOn
              ? "bg-sky-500 hover:bg-sky-600 text-white shadow-md shadow-sky-500/30"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
    }`;
    const btnLabel = "hidden sm:inline max-lg:landscape:hidden";

    // No floating card of its own — sits directly in the parent's container,
    // spread across its full width via justify-between.
    return (
        <div className="flex items-center justify-between w-full gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 sm:px-1.5 sm:py-1.5 sm:rounded-lg sm:bg-slate-50 sm:dark:bg-slate-800/50 sm:border sm:border-slate-200 sm:dark:border-slate-700">
                <button
                    onClick={toggleMic}
                    className={btn(micOn)}
                    title={micOn ? "Mute" : "Unmute"}
                >
                    {micOn ? <Mic size={16} /> : <MicOff size={16} />}
                    <span className={btnLabel}>{micOn ? "Mic On" : "Mic Off"}</span>
                </button>
                {/* Fixed to the same h-9 as every other pill here — used to
                    stack "Powered by" over the logo with its own padding,
                    taller than a button and throwing off the whole bar's
                    vertical alignment. */}
                <div
                    className="hidden sm:flex max-lg:landscape:hidden h-9 items-center gap-1 px-2.5 rounded-lg bg-white dark:bg-white"
                    title="Krisp AI noise cancellation filters your mic — runs entirely in your browser, removes background noise (fans, traffic, typing) before it reaches other participants."
                >
                    <span className="text-[7px] font-semibold uppercase tracking-wider leading-none text-slate-400 whitespace-nowrap">
                        Powered by
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/krisp-logo.svg" alt="Krisp" className="h-3 w-auto" />
                </div>
            </div>

            <button
                onClick={toggleCam}
                className={btn(camOn)}
                title={camOn ? "Camera off" : "Camera on"}
            >
                {camOn ? <Video size={16} /> : <VideoOff size={16} />}
                <span className={btnLabel}>{camOn ? "Cam On" : "Cam Off"}</span>
            </button>

            {screenShareEnabled && (
                <button
                    onClick={toggleScreen}
                    className={btn(screenOn)}
                    title={screenOn ? "Stop sharing" : "Share screen"}
                >
                    {screenOn ? (
                        <MonitorOff size={16} />
                    ) : (
                        <Monitor size={16} />
                    )}
                    <span className={btnLabel}>{screenOn ? "Sharing" : "Share"}</span>
                </button>
            )}

            <Menu shadow="md" width={260} position="top">
                <Menu.Target>
                    <button
                        className={btn(effects.watermark || effects.pip || effects.captions || blurOn)}
                        title="Effects"
                    >
                        <Sparkles size={16} />
                        <span className={btnLabel}>Effects</span>
                    </button>
                </Menu.Target>
                <Menu.Dropdown>
                    <Menu.Label>Video effects</Menu.Label>
                    <Menu.Item
                        onClick={() => onToggleBlur?.()}
                        closeMenuOnClick={false}
                        leftSection={
                            blurOn ? <IconCheck size={16} /> : <span style={{ width: 16, display: "inline-block" }} />
                        }
                    >
                        Background blur
                    </Menu.Item>
                    <Menu.Item
                        onClick={() => onToggleEffect?.("watermark")}
                        closeMenuOnClick={false}
                        leftSection={
                            effects.watermark ? <IconCheck size={16} /> : <span style={{ width: 16, display: "inline-block" }} />
                        }
                    >
                        Watermark / timestamp
                    </Menu.Item>
                    <Menu.Item
                        onClick={() => screenOn && onToggleEffect?.("pip")}
                        closeMenuOnClick={false}
                        disabled={!screenOn}
                        leftSection={
                            effects.pip ? <IconCheck size={16} /> : <span style={{ width: 16, display: "inline-block" }} />
                        }
                    >
                        Webcam bubble on screen-share
                    </Menu.Item>
                    <Menu.Item
                        onClick={() => captionsSupported && onToggleEffect?.("captions")}
                        closeMenuOnClick={false}
                        disabled={!captionsSupported}
                        leftSection={
                            effects.captions ? <IconCheck size={16} /> : <span style={{ width: 16, display: "inline-block" }} />
                        }
                    >
                        Live captions
                    </Menu.Item>
                    {effects.captions && (
                        <Text size="xs" c="dimmed" px="sm" pb="xs" maw={230}>
                            Captions are transcribed by your browser's speech service
                            (not run locally, unlike Krisp) — audio leaves this device
                            for transcription while captions are on.
                        </Text>
                    )}
                    {!captionsSupported && (
                        <Text size="xs" c="dimmed" px="sm" pb="xs" maw={230}>
                            Live captions aren't supported in this browser.
                        </Text>
                    )}
                </Menu.Dropdown>
            </Menu>
            </div>

            <button
                onClick={handleLeave}
                disabled={!!leaveDisabledReason}
                className={
                    leaveDisabledReason
                        ? "flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed"
                        : btn(true, true)
                }
                title={leaveDisabledReason ?? "Leave"}
            >
                <PhoneOff size={16} />
                <span className={btnLabel}>Leave</span>
            </button>
        </div>
    );
}
