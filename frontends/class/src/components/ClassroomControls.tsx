"use client";

import React, { useState, useEffect } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { useNotifications } from "@/lib/toast";
import { useDismissable } from "@/hooks/useDismissable";
import { Microphone1, Video, LaptopPhone, SparkleFill, Check } from "@tailgrids/icons";
import { VIRTUAL_BACKGROUND_OPTIONS } from "@/lib/backgroundImages";
import { MicrophoneOff as IconMicrophoneOff, VideoOff as IconVideoOff, ScreenShareOff as IconDeviceDesktopOff, PhoneOff as IconPhoneOff } from "@/components/icons/ClassroomIcons";
const Sparkles = (p: any) => <SparkleFill {...p} />;
const Mic = (p: any) => <Microphone1 {...p} />;
const MicOff = (p: any) => <IconMicrophoneOff {...p} />;
const VideoOff = (p: any) => <IconVideoOff {...p} />;
const Monitor = (p: any) => <LaptopPhone {...p} />;
const MonitorOff = (p: any) => <IconDeviceDesktopOff {...p} />;
const PhoneOff = (p: any) => <IconPhoneOff {...p} />;

interface ClassroomControlsProps {
    screenShareEnabled?: boolean;
    onLeave: () => void; // Required - parent manages graceful exit
    leaveDisabledReason?: string | null;
    effects?: { watermark: boolean; pip: boolean; captions: boolean };
    onToggleEffect?: (key: "watermark" | "pip" | "captions") => void;
    blurOn?: boolean;
    onToggleBlur?: () => void;
    bgImagePath?: string | null;
    onSetBackgroundImage?: (path: string) => void;
}

export default function ClassroomControls({
    screenShareEnabled = true,
    onLeave,
    leaveDisabledReason = null,
    effects = { watermark: false, pip: false, captions: false },
    onToggleEffect,
    blurOn = false,
    onToggleBlur,
    bgImagePath = null,
    onSetBackgroundImage,
}: ClassroomControlsProps) {
    const notifications = useNotifications();
    const { localParticipant } = useLocalParticipant();
    const [captionsSupported] = useState(
        () =>
            typeof window !== "undefined" &&
            !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition),
    );

    const [micOn, setMicOn] = useState(false);
    const [camOn, setCamOn] = useState(false);
    const [screenOn, setScreenOn] = useState(false);
    const [effectsOpen, setEffectsOpen] = useState(false);
    const effectsRef = useDismissable<HTMLDivElement>(() => setEffectsOpen(false));

    useEffect(() => {
        setMicOn(localParticipant.isMicrophoneEnabled);
        setCamOn(localParticipant.isCameraEnabled);
    }, [localParticipant.isMicrophoneEnabled, localParticipant.isCameraEnabled]);

    const toggleMic = async () => {
        try {
            await localParticipant.setMicrophoneEnabled(!micOn);
            setMicOn(!micOn);
        } catch {
            notifications.show({ title: "Blocked by teacher", message: "Your microphone has been muted by the teacher.", color: "red" });
        }
    };
    const toggleCam = async () => {
        try {
            await localParticipant.setCameraEnabled(!camOn);
            setCamOn(!camOn);
        } catch {
            notifications.show({ title: "Blocked by teacher", message: "Your camera has been turned off by the teacher.", color: "red" });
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
                notifications.show({ title: "Blocked by teacher", message: "Screen sharing has been disabled by the teacher.", color: "red" });
            }
        }
    };
    const handleLeave = () => { onLeave(); };

    const btn = (isOn: boolean, danger = false) =>
        `flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none
    ${danger ? "bg-red-500 hover:bg-red-600 text-white shadow-md shadow-red-500/25" : isOn ? "bg-[#F87B1B] hover:bg-[#E06A0F] text-white shadow-md shadow-[#F87B1B]/30" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"}`;
    const btnLabel = "hidden sm:inline max-lg:landscape:hidden";

    const menuItem = (
        label: string,
        checked: boolean,
        disabled: boolean,
        onClick: () => void,
    ) => (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
        >
            {checked ? <Check size={16} className="shrink-0" /> : <span style={{ width: 16, display: "inline-block" }} className="shrink-0" />}
            {label}
        </button>
    );

    return (
        <div className="flex items-center justify-between w-full gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 sm:px-1.5 sm:py-1.5 sm:rounded-lg sm:bg-slate-50 sm:dark:bg-slate-800/50 sm:border sm:border-slate-200 sm:dark:border-slate-700">
                <button onClick={toggleMic} className={btn(micOn)} title={micOn ? "Mute" : "Unmute"}>
                    {micOn ? <Mic size={16} /> : <MicOff size={16} />}
                    <span className={btnLabel}>{micOn ? "Mic On" : "Mic Off"}</span>
                </button>
                {/* Fixed to the same h-9 as every other pill here - used to
                    stack "Powered by" over the logo with its own padding,
                    which made this pill taller than the rest and broke
                    vertical alignment. */}
                <div className="hidden sm:flex max-lg:landscape:hidden h-9 items-center gap-1 px-2.5 rounded-lg bg-white dark:bg-white" title="Krisp AI noise cancellation filters your mic - runs entirely in your browser, removes background noise (fans, traffic, typing) before it reaches other participants.">
                    <span className="text-[7px] font-semibold uppercase tracking-wider leading-none text-slate-400 whitespace-nowrap">Powered by</span>
                    <img src="/krisp-logo.svg" alt="Krisp" className="h-3 w-auto" />
                </div>
            </div>

            <button onClick={toggleCam} className={btn(camOn)} title={camOn ? "Camera off" : "Camera on"}>
                {camOn ? <Video size={16} /> : <VideoOff size={16} />}
                <span className={btnLabel}>{camOn ? "Cam On" : "Cam Off"}</span>
            </button>

            {screenShareEnabled && (
                <button onClick={toggleScreen} className={btn(screenOn)} title={screenOn ? "Stop sharing" : "Share screen"}>
                    {screenOn ? <MonitorOff size={16} /> : <Monitor size={16} />}
                    <span className={btnLabel}>{screenOn ? "Sharing" : "Share"}</span>
                </button>
            )}

            <div className="relative" ref={effectsRef}>
                <button
                    className={btn(effects.watermark || effects.pip || effects.captions || blurOn || !!bgImagePath)}
                    title="Effects"
                    onClick={() => setEffectsOpen((o) => !o)}
                >
                    <Sparkles size={16} />
                    <span className={btnLabel}>Effects</span>
                </button>
                {effectsOpen && (
                    <div className="absolute bottom-full mb-2 right-0 w-[260px] rounded-lg shadow-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1.5 z-30">
                        <p className="px-3 pt-1.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Video effects</p>
                        {menuItem("Background blur", blurOn, false, () => onToggleBlur?.())}
                        <p className="px-3 pt-1.5 pb-1 text-xs font-semibold text-slate-500 dark:text-slate-400">Custom background</p>
                        <div className="flex gap-1.5 px-3 pb-2 flex-wrap">
                            {VIRTUAL_BACKGROUND_OPTIONS.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => onSetBackgroundImage?.(opt.path)}
                                    title={opt.label}
                                    className={`w-11 h-11 rounded-lg overflow-hidden border-2 ${bgImagePath === opt.path ? "border-[#F87B1B]" : "border-transparent"}`}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={opt.thumbPath} alt={opt.label} className="w-full h-full object-cover block" />
                                </button>
                            ))}
                        </div>
                        {menuItem("Watermark / timestamp", effects.watermark, false, () => onToggleEffect?.("watermark"))}
                        {menuItem("Webcam bubble on screen-share", effects.pip, !screenOn, () => screenOn && onToggleEffect?.("pip"))}
                        {menuItem("Live captions", effects.captions, !captionsSupported, () => captionsSupported && onToggleEffect?.("captions"))}
                        {effects.captions && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 px-3 pb-1.5" style={{ maxWidth: 230 }}>
                                Captions are transcribed by your browser's speech service (not run locally, unlike Krisp) - audio leaves this device for transcription while captions are on.
                            </p>
                        )}
                        {!captionsSupported && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 px-3 pb-1.5" style={{ maxWidth: 230 }}>
                                Live captions aren't supported in this browser.
                            </p>
                        )}
                    </div>
                )}
            </div>
            </div>

            <button onClick={handleLeave} disabled={!!leaveDisabledReason}
                className={leaveDisabledReason ? "flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed" : btn(true, true)}
                title={leaveDisabledReason ?? "Leave"}>
                <PhoneOff size={16} />
                <span className={btnLabel}>Leave</span>
            </button>
        </div>
    );
}
