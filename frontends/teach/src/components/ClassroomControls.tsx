"use client";

import React, { useState, useEffect } from "react";
import { useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { useDismissable } from "@/hooks/useDismissable";
import { Microphone1, Video, SparkleFill, Check } from "@tailgrids/icons";
import { VIRTUAL_BACKGROUND_OPTIONS } from "@/lib/backgroundImages";
import { MicrophoneOff as IconMicrophoneOff, VideoOff as IconVideoOff, ScreenShare as IconScreenShare, ScreenShareOff as IconScreenShareOff, PhoneOff as IconPhoneOff } from "@/components/icons/ClassroomIcons";
const Mic = (p: any) => <Microphone1 {...p} />;
const MicOff = (p: any) => <IconMicrophoneOff {...p} />;
const VideoOff = (p: any) => <IconVideoOff {...p} />;
const Monitor = (p: any) => <IconScreenShare {...p} />;
const MonitorOff = (p: any) => <IconScreenShareOff {...p} />;
const PhoneOff = (p: any) => <IconPhoneOff {...p} />;
const Sparkles = (p: any) => <SparkleFill {...p} />;

interface ClassroomControlsProps {
    screenShareEnabled?: boolean;
    onLeave: () => void; // Required - parent manages graceful exit
    // While set, Leave is disabled - used so nobody can leave before their own
    // camera/mic has even had a turn in the recording queue.
    leaveDisabledReason?: string | null;
    // True while muted but the mic-audio-graph's mute-immune monitor tap
    // detects real talking - shows a nudge tooltip on the mic button. See
    // TeacherClassroom.tsx's polling effect for how this is derived.
    mutedButTalking?: boolean;
    // Video compositor addon toggles (#7 watermark, #8 webcam PiP on
    // screen-share, #10 live captions) - see @/lib/videoCompositor and
    // TeacherClassroom.tsx's toggleEffect. Purely presentational here; all
    // actual layer register/unregister logic lives in the parent.
    effects?: { watermark: boolean; pip: boolean; captions: boolean };
    onToggleEffect?: (key: "watermark" | "pip" | "captions") => void;
    // #1 background blur - separate from `effects` since it's setProcessor()-
    // based (like Krisp), not a compositor layer. See TeacherClassroom.tsx's
    // toggleBlur.
    blurOn?: boolean;
    onToggleBlur?: () => void;
    // #1b custom background image - same setProcessor() mechanism as blur
    // above (mutually exclusive with it), see TeacherClassroom.tsx's
    // setBackgroundImage. bgImagePath is the currently-selected image's
    // `path` (from VIRTUAL_BACKGROUND_OPTIONS), or null when off.
    bgImagePath?: string | null;
    onSetBackgroundImage?: (path: string) => void;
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
    bgImagePath = null,
    onSetBackgroundImage,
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
    const [effectsOpen, setEffectsOpen] = useState(false);
    const effectsRef = useDismissable<HTMLDivElement>(() => setEffectsOpen(false));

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

    // Active (on) state uses a solid, saturated fill - same visual weight as
    // the danger/Leave button below - instead of the previous pale sky-50
    // tint, which read as barely different from the "off" gray state and
    // made it hard to tell mic/cam were actually on at a glance.
    // Compact by default: icon-only below sm, icon+label from sm up - was a
    // fixed px-4 py-2.5 with an always-visible label, which is what forced
    // this whole bar to overflow/wrap on a phone-width viewport.
    const btn = (isOn: boolean, danger = false) =>
        `flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none
    ${
        danger
            ? "bg-red-500 hover:bg-red-600 text-white shadow-md shadow-red-500/25"
            : isOn
              ? "bg-[#F87B1B] hover:bg-[#E06A0F] text-white shadow-md shadow-[#F87B1B]/30"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
    }`;
    const btnLabel = "hidden sm:inline max-lg:landscape:hidden";

    // No floating card of its own anymore - this sits directly in whatever
    // container the parent (TeacherClassroom) already gives it, spread across
    // that container's full width via justify-between instead of clustering
    // in the middle of a separate pill.
    return (
        <div className="flex items-center justify-between w-full gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 sm:px-1.5 sm:py-1.5 sm:rounded-lg sm:bg-slate-50 sm:dark:bg-slate-800/50 sm:border sm:border-slate-200 sm:dark:border-slate-700">
                <div className="relative">
                    <button
                        onClick={toggleMic}
                        className={btn(micOn)}
                        title={micOn ? "Mute" : "Unmute"}
                    >
                        {micOn ? <Mic size={16} /> : <MicOff size={16} />}
                        <span className={btnLabel}>{micOn ? "Mic On" : "Mic Off"}</span>
                    </button>
                    {mutedButTalking && (
                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-md bg-red-600 px-2 py-1 text-xs text-white z-20">
                            You&apos;re muted, but it looks like you&apos;re talking
                        </span>
                    )}
                </div>
                {/* Fixed to the same h-9 as every other pill here - this used
                    to stack "Powered by" over the logo with its own padding,
                    taller than a button and throwing off the whole bar's
                    vertical alignment. One row, tiny label, small logo. */}
                <div
                    className="hidden sm:flex max-lg:landscape:hidden h-9 items-center gap-1 px-2.5 rounded-lg bg-white dark:bg-white"
                    title="Krisp AI noise cancellation filters your mic - runs entirely in your browser, removes background noise (fans, traffic, typing) before it reaches other participants."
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

            <div className="relative" ref={effectsRef}>
                <button
                    onClick={() => setEffectsOpen((v) => !v)}
                    className={btn(effects.watermark || effects.pip || effects.captions || blurOn || !!bgImagePath)}
                    title="Effects"
                >
                    <Sparkles size={16} />
                    <span className={btnLabel}>Effects</span>
                </button>
                {effectsOpen && (
                    <div className="absolute bottom-full mb-2 left-0 w-[260px] rounded-xl shadow-lg border p-1.5 z-50 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                        <p className="text-xs font-bold uppercase text-slate-500 px-2.5 py-1.5">Video effects</p>
                        <button
                            type="button"
                            onClick={() => onToggleBlur?.()}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            {blurOn ? <Check size={16} /> : <span style={{ width: 16, display: "inline-block" }} />}
                            Background blur
                        </button>
                        <p className="text-xs font-bold uppercase text-slate-500 px-2.5 pt-2 pb-1">Custom background</p>
                        <div className="flex gap-1.5 px-2.5 pb-2 flex-wrap">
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
                        <button
                            type="button"
                            onClick={() => onToggleEffect?.("watermark")}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            {effects.watermark ? <Check size={16} /> : <span style={{ width: 16, display: "inline-block" }} />}
                            Watermark / timestamp
                        </button>
                        <button
                            type="button"
                            onClick={() => screenOn && onToggleEffect?.("pip")}
                            disabled={!screenOn}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-left hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {effects.pip ? <Check size={16} /> : <span style={{ width: 16, display: "inline-block" }} />}
                            Webcam bubble on screen-share
                        </button>
                        <button
                            type="button"
                            onClick={() => captionsSupported && onToggleEffect?.("captions")}
                            disabled={!captionsSupported}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm text-left hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {effects.captions ? <Check size={16} /> : <span style={{ width: 16, display: "inline-block" }} />}
                            Live captions
                        </button>
                        {effects.captions && (
                            <p className="text-xs text-slate-500 px-2.5 pb-2 max-w-[230px]">
                                Captions are transcribed by your browser's speech service
                                (not run locally, unlike Krisp) - audio leaves this device
                                for transcription while captions are on.
                            </p>
                        )}
                        {!captionsSupported && (
                            <p className="text-xs text-slate-500 px-2.5 pb-2 max-w-[230px]">
                                Live captions aren't supported in this browser.
                            </p>
                        )}
                    </div>
                )}
            </div>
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
