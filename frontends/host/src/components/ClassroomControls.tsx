"use client";

import React, { useState, useEffect } from "react";
import { useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { Tooltip, Menu, Text } from "@mantine/core";
import {
    IconMicrophone,
    IconMicrophoneOff,
    IconVideo,
    IconVideoOff,
    IconScreenShare,
    IconScreenShareOff,
    IconPhoneOff,
    IconSparkles,
    IconCheck,
} from "@tabler/icons-react";
const Mic = (p: any) => <IconMicrophone {...p} />;
const MicOff = (p: any) => <IconMicrophoneOff {...p} />;
const Video = (p: any) => <IconVideo {...p} />;
const VideoOff = (p: any) => <IconVideoOff {...p} />;
const Monitor = (p: any) => <IconScreenShare {...p} />;
const MonitorOff = (p: any) => <IconScreenShareOff {...p} />;
const PhoneOff = (p: any) => <IconPhoneOff {...p} />;
const Sparkles = (p: any) => <IconSparkles {...p} />;

interface ClassroomControlsProps {
    screenShareEnabled?: boolean;
    onLeave: () => void; // Required — parent manages graceful exit
    // While set, Leave is disabled — used so nobody can leave before their own
    // camera/mic has even had a turn in the recording queue.
    leaveDisabledReason?: string | null;
    // True while muted but the mic-audio-graph's mute-immune monitor tap
    // detects real talking — shows a nudge tooltip on the mic button. See
    // TeacherClassroom.tsx's polling effect for how this is derived.
    mutedButTalking?: boolean;
    // Video compositor addon toggles (#7 watermark, #8 webcam PiP on
    // screen-share, #10 live captions) — see @/lib/videoCompositor and
    // TeacherClassroom.tsx's toggleEffect. Purely presentational here; all
    // actual layer register/unregister logic lives in the parent.
    effects?: { watermark: boolean; pip: boolean; captions: boolean };
    onToggleEffect?: (key: "watermark" | "pip" | "captions") => void;
    // #1 background blur — separate from `effects` since it's setProcessor()-
    // based (like Krisp), not a compositor layer. See TeacherClassroom.tsx's
    // toggleBlur.
    blurOn?: boolean;
    onToggleBlur?: () => void;
}

export default function ClassroomControls({
    screenShareEnabled = true,
    onLeave,
    leaveDisabledReason = null,
    mutedButTalking = false,
    effects = { watermark: false, pip: false, captions: false },
    onToggleEffect,
    blurOn = false,
    onToggleBlur,
}: ClassroomControlsProps) {
    const { localParticipant } = useLocalParticipant();
    const cameraTracks = useTracks([Track.Source.Camera]);
    const screenShareTracks = useTracks([Track.Source.ScreenShare]);
    const [captionsSupported] = useState(
        () =>
            typeof window !== "undefined" &&
            !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition),
    );

    const [micOn, setMicOn] = useState(false);
    const [camOn, setCamOn] = useState(false);
    const [screenOn, setScreenOn] = useState(false);

    useEffect(() => {
        setMicOn(localParticipant.isMicrophoneEnabled);
        setCamOn(localParticipant.isCameraEnabled);
    }, [
        localParticipant.isMicrophoneEnabled,
        localParticipant.isCameraEnabled,
    ]);

    const toggleMic = async () => {
        await localParticipant.setMicrophoneEnabled(!micOn);
        setMicOn(!micOn);
    };
    const toggleCam = async () => {
        await localParticipant.setCameraEnabled(!camOn);
        setCamOn(!camOn);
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
    // Compact by default: icon-only below sm, icon+label from sm up — was a
    // fixed px-4 py-2.5 with an always-visible label, which is what forced
    // this whole bar to overflow/wrap on a phone-width viewport.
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

    // No floating card of its own anymore — this sits directly in whatever
    // container the parent (TeacherClassroom) already gives it, spread across
    // that container's full width via justify-between instead of clustering
    // in the middle of a separate pill.
    return (
        <div className="flex items-center justify-between w-full gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 sm:px-1.5 sm:py-1.5 sm:rounded-lg sm:bg-slate-50 sm:dark:bg-slate-800/50 sm:border sm:border-slate-200 sm:dark:border-slate-700">
                <Tooltip
                    label="You're muted, but it looks like you're talking"
                    opened={mutedButTalking}
                    position="top"
                    color="red"
                    withArrow
                >
                    <button
                        onClick={toggleMic}
                        className={btn(micOn)}
                        title={micOn ? "Mute" : "Unmute"}
                    >
                        {micOn ? <Mic size={16} /> : <MicOff size={16} />}
                        <span className={btnLabel}>{micOn ? "Mic On" : "Mic Off"}</span>
                    </button>
                </Tooltip>
                {/* Fixed to the same h-9 as every other pill here — this used
                    to stack "Powered by" over the logo with its own padding,
                    taller than a button and throwing off the whole bar's
                    vertical alignment. One row, tiny label, small logo. */}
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
