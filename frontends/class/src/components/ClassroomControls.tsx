"use client";

import React, { useState, useEffect } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { useNotifications } from "@/lib/toast";
import { Microphone1, Video, SparkleFill } from "@tailgrids/icons";
import { VIRTUAL_BACKGROUND_OPTIONS } from "@/lib/backgroundImages";
import { OverlaySheet } from "@/components/ui/OverlaySheet";
import { MicrophoneOff as IconMicrophoneOff, VideoOff as IconVideoOff, ScreenShare as IconScreenShare, ScreenShareOff as IconScreenShareOff, PhoneOff as IconPhoneOff } from "@/components/icons/ClassroomIcons";

interface ClassroomControlsProps {
    screenShareEnabled?: boolean;
    onLeave: () => void; // Required - parent manages graceful exit
    // While set, Leave is disabled - nobody can leave before their own
    // camera/mic has had a turn in the recording queue.
    leaveDisabledReason?: string | null;
    /** Dock mode (used by the classroom shell): Leave is placed by the parent. */
    bar?: boolean;
    // Video compositor addon toggles (watermark, webcam bubble, captions).
    // Purely presentational here; layer register/unregister lives in the parent.
    effects?: { watermark: boolean; pip: boolean; captions: boolean };
    onToggleEffect?: (key: "watermark" | "pip" | "captions") => void;
    // Background blur and custom background image share one processor slot
    // (mutually exclusive) - see toggleBlur / setBackgroundImage in the parent.
    blurOn?: boolean;
    onToggleBlur?: () => void;
    bgImagePath?: string | null;
    onSetBackgroundImage?: (path: string) => void;
}

// One dock control: glyph over a caption. State is shown by an indicator rail
// on top (orange = live) and by glyph colour (red = muted/off), never a filled
// pill - so the bar reads as an instrument strip, not a row of buttons.
function DockItem({
    label,
    icon,
    live,
    off,
    onClick,
    title,
    disabled,
    pressed,
}: {
    label: string;
    icon: React.ReactNode;
    live?: boolean;
    off?: boolean;
    onClick: () => void;
    title: string;
    disabled?: boolean;
    pressed?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            aria-label={title}
            aria-pressed={pressed}
            disabled={disabled}
            className="group relative flex h-14 min-w-[52px] flex-col items-center justify-center gap-1 px-2 outline-none transition-colors hover:bg-white/5 focus-visible:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 sm:min-w-[60px]"
        >
            <span className={`absolute inset-x-2 top-0 h-0.5 transition-colors ${live ? "bg-[#F87B1B]" : "bg-transparent"}`} />
            <span className={off ? "text-red-400" : live ? "text-white" : "text-slate-300 group-hover:text-white"}>{icon}</span>
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${off ? "text-red-400" : live ? "text-white" : "text-slate-400"}`}>{label}</span>
        </button>
    );
}

function SwitchRow({
    label,
    hint,
    checked,
    disabled,
    onChange,
}: {
    label: string;
    hint?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: () => void;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            disabled={disabled}
            onClick={onChange}
            className="flex w-full items-center justify-between gap-4 border-b border-slate-100 py-3 text-left disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800"
        >
            <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900 dark:text-white">{label}</span>
                {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
            </span>
            <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-[#F87B1B]" : "bg-slate-300 dark:bg-slate-600"}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
            </span>
        </button>
    );
}

export default function ClassroomControls({
    screenShareEnabled = true,
    onLeave,
    leaveDisabledReason = null,
    bar = false,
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

    const effectsActive = effects.watermark || effects.pip || effects.captions || blurOn || !!bgImagePath;

    return (
        <div className="flex items-stretch divide-x divide-white/10">
            <div className="flex items-stretch">
                <DockItem
                    label={micOn ? "Mic" : "Muted"}
                    title={micOn ? "Mute microphone" : "Unmute microphone"}
                    live={micOn}
                    off={!micOn}
                    pressed={micOn}
                    onClick={toggleMic}
                    icon={micOn ? <Microphone1 size={18} /> : <IconMicrophoneOff size={18} />}
                />
                <DockItem
                    label={camOn ? "Camera" : "Cam off"}
                    title={camOn ? "Turn camera off" : "Turn camera on"}
                    live={camOn}
                    off={!camOn}
                    pressed={camOn}
                    onClick={toggleCam}
                    icon={camOn ? <Video size={18} /> : <IconVideoOff size={18} />}
                />
            </div>

            <div className="flex items-stretch">
                {screenShareEnabled && (
                    <DockItem
                        label={screenOn ? "Stop share" : "Present"}
                        title={screenOn ? "Stop sharing" : "Share screen"}
                        live={screenOn}
                        pressed={screenOn}
                        onClick={toggleScreen}
                        icon={screenOn ? <IconScreenShareOff size={18} /> : <IconScreenShare size={18} />}
                    />
                )}
                <DockItem
                    label="Effects"
                    title="Video effects"
                    live={effectsActive}
                    onClick={() => setEffectsOpen(true)}
                    icon={<SparkleFill size={18} />}
                />
            </div>

            {!bar && (
                <DockItem
                    label="Leave"
                    title={leaveDisabledReason ?? "Leave"}
                    off
                    disabled={!!leaveDisabledReason}
                    onClick={onLeave}
                    icon={<IconPhoneOff size={18} />}
                />
            )}

            {effectsOpen && (
                <OverlaySheet title="Video effects" subtitle="Applies to your own camera feed." onClose={() => setEffectsOpen(false)}>
                    <section>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Background</h3>
                        <div className="border-t border-slate-200 dark:border-slate-700">
                            <SwitchRow label="Blur background" checked={blurOn} onChange={() => onToggleBlur?.()} />
                        </div>
                        <div className="mt-3 grid grid-cols-4 gap-2">
                            {VIRTUAL_BACKGROUND_OPTIONS.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => onSetBackgroundImage?.(opt.path)}
                                    title={opt.label}
                                    aria-pressed={bgImagePath === opt.path}
                                    className={`aspect-video overflow-hidden rounded-md border-2 ${bgImagePath === opt.path ? "border-[#F87B1B]" : "border-transparent"}`}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={opt.thumbPath} alt={opt.label} className="block h-full w-full object-cover" />
                                </button>
                            ))}
                        </div>
                    </section>

                    <section className="mt-6">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Overlays</h3>
                        <div className="border-t border-slate-200 dark:border-slate-700">
                            <SwitchRow label="Watermark and timestamp" checked={effects.watermark} onChange={() => onToggleEffect?.("watermark")} />
                            <SwitchRow
                                label="Webcam bubble on screen share"
                                hint={screenOn ? undefined : "Start sharing your screen to use this."}
                                checked={effects.pip}
                                disabled={!screenOn}
                                onChange={() => onToggleEffect?.("pip")}
                            />
                            <SwitchRow
                                label="Live captions"
                                hint={
                                    !captionsSupported
                                        ? "Not supported in this browser."
                                        : effects.captions
                                          ? "Transcribed by your browser's speech service - audio leaves this device while on."
                                          : undefined
                                }
                                checked={effects.captions}
                                disabled={!captionsSupported}
                                onChange={() => onToggleEffect?.("captions")}
                            />
                        </div>
                    </section>
                </OverlaySheet>
            )}
        </div>
    );
}
