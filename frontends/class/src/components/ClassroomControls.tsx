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
    /** Extra dock buttons rendered before Leave (e.g. the teacher's poll composer). */
    extra?: React.ReactNode;
    /** Tooltip / aria label for the leave button. */
    leaveLabel?: string;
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

// One dock control: a round icon button, caption only as tooltip. State is
// colour: orange = live/on, red glyph = muted/off, red fill = leave.
export function DockItem({
    icon,
    live,
    off,
    danger,
    onClick,
    title,
    disabled,
    pressed,
}: {
    icon: React.ReactNode;
    live?: boolean;
    off?: boolean;
    danger?: boolean;
    onClick: () => void;
    title: string;
    disabled?: boolean;
    pressed?: boolean;
}) {
    const tone = danger
        ? "bg-red-600 text-white hover:bg-red-700"
        : live
          ? "bg-[#F87B1B] text-white hover:bg-[#E06A0F]"
          : off
            ? "bg-room-line text-red-600 hover:bg-room-line-hover dark:text-red-400"
            : "bg-room-line text-room-fg hover:bg-room-line-hover";
    return (
        <button
            type="button"
            onClick={onClick}
            title={title}
            aria-label={title}
            aria-pressed={pressed}
            disabled={disabled}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-room-bar disabled:cursor-not-allowed disabled:opacity-40 ${tone}`}
        >
            {icon}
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
    extra = null,
    leaveLabel = "Leave",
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
        <>
            <DockItem
                title={micOn ? "Mute microphone" : "Unmute microphone"}
                live={micOn}
                off={!micOn}
                pressed={micOn}
                onClick={toggleMic}
                icon={micOn ? <Microphone1 size={22} /> : <IconMicrophoneOff size={22} />}
            />
            <DockItem
                title={camOn ? "Turn camera off" : "Turn camera on"}
                live={camOn}
                off={!camOn}
                pressed={camOn}
                onClick={toggleCam}
                icon={camOn ? <Video size={22} /> : <IconVideoOff size={22} />}
            />
                        {screenShareEnabled && (
                <DockItem
                    title={screenOn ? "Stop sharing" : "Share screen"}
                    live={screenOn}
                    pressed={screenOn}
                    onClick={toggleScreen}
                    icon={screenOn ? <IconScreenShareOff size={22} /> : <IconScreenShare size={22} />}
                />
            )}
            <DockItem title="Video effects" live={effectsActive} onClick={() => setEffectsOpen(true)} icon={<SparkleFill size={22} />} />
            {extra}
            <span className="mx-0.5 h-6 w-px shrink-0 bg-room-line" aria-hidden />
            <DockItem
                title={leaveDisabledReason ?? leaveLabel}
                danger
                disabled={!!leaveDisabledReason}
                onClick={onLeave}
                icon={<IconPhoneOff size={22} />}
            />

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
        </>
    );
}
