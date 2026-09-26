"use client";

import React, { useState, useEffect, useRef } from "react";
import { Video, Microphone1 } from "@tailgrids/icons";
import { VideoOff as IconVideoOff, MicrophoneOff as IconMicrophoneOff } from "@/components/icons/ClassroomIcons";

interface PreJoinScreenProps {
    displayName: string;
    onJoin: (opts: { micEnabled: boolean; camEnabled: boolean }) => void;
    role?: "TEACHER" | "STUDENT";
    avatarUrl?: string | null;
}

function SwitchRow({
    label,
    hint,
    on,
    onToggle,
    icon,
}: {
    label: string;
    hint: string;
    on: boolean;
    onToggle: () => void;
    icon: React.ReactNode;
}) {
    return (
    <div className="flex items-center gap-3 border-b border-room-line py-4">
        <span className={`shrink-0 ${on ? "text-[#F87B1B]" : "text-room-muted"}`}>{icon}</span>
        <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-room-fg">{label}</p>
            <p className="text-xs text-room-muted">{hint}</p>
        </div>
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={label}
            onClick={onToggle}
            className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                on ? "border-[#F87B1B] bg-[#F87B1B]" : "border-room-line-hover bg-room-bg"
            }`}
        >
            <span
                className={`absolute top-0.5 rounded-full bg-white transition-all ${on ? "left-[22px]" : "left-0.5"}`}
                style={{ width: 18, height: 18 }}
            />
        </button>
    </div>
    );
}

// Pre-join screen where the user selects their camera/mic state before entering
// the LiveKit room. Shows a camera preview if enabled.
export default function PreJoinScreen({
    displayName,
    onJoin,
    role = "STUDENT",
    avatarUrl,
}: PreJoinScreenProps) {
    const [micEnabled, setMicEnabled] = useState(true);
    const [camEnabled, setCamEnabled] = useState(true);
    const [camError, setCamError] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    useEffect(() => {
        let active = true;
        const setupPreview = async () => {
            if (!camEnabled) {
                if (streamRef.current) {
                    streamRef.current.getTracks().forEach((t) => t.stop());
                    streamRef.current = null;
                }
                if (videoRef.current) videoRef.current.srcObject = null;
                return;
            }
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: false,
                });
                if (!active) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                streamRef.current = stream;
                if (videoRef.current) videoRef.current.srcObject = stream;
                setCamError(null);
            } catch {
                setCamError(
                    "Couldn't access camera. Check browser permissions.",
                );
            }
        };
        setupPreview();
        return () => {
            active = false;
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
            }
        };
    }, [camEnabled]);

    // Accepts explicit overrides because "Join without Camera & Mic" below calls
    // setCamEnabled(false)/setMicEnabled(false) and then this in the same click
    // handler - those setState calls haven't re-rendered yet, so reading
    // camEnabled/micEnabled from closure here would still see their PREVIOUS
    // values (true/true by default), joining with camera+mic on regardless of
    // what the button says. Passing the values directly sidesteps the stale
    // closure entirely.
    const handleJoin = (overrideMic?: boolean, overrideCam?: boolean) => {
        // Stop the preview stream before joining - LiveKit will handle the actual device.
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
        onJoin({
            micEnabled: overrideMic ?? micEnabled,
            camEnabled: overrideCam ?? camEnabled,
        });
    };

    const joinLabel = role === "TEACHER" ? "Start class" : "Join class";

    return (
        <div className="fixed inset-x-0 bottom-0 top-14 z-40 flex flex-col overflow-y-auto bg-room-bg lg:flex-row">
            <div className="relative flex min-h-[260px] flex-1 items-center justify-center bg-room-bg">
                {camEnabled && !camError ? (
                    <video ref={videoRef} autoPlay muted playsInline className="absolute inset-0 h-full w-full scale-x-[-1] object-cover" />
                ) : (
                    <div className="flex flex-col items-center gap-3 px-6 text-center text-room-muted">
                        <IconVideoOff size={40} />
                        <p className="text-sm">{camError || "Camera is off"}</p>
                    </div>
                )}
                <div className="absolute left-4 top-4 flex items-center gap-3 bg-room-surface px-3 py-2">
                    {avatarUrl ? (
                        <img src={avatarUrl} alt={displayName} className="h-8 w-8 rounded object-cover" />
                    ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded bg-[#F87B1B] text-sm font-bold text-white">
                            {displayName.charAt(0).toUpperCase()}
                        </span>
                    )}
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold leading-tight text-room-fg">{displayName}</p>
                        <p className="text-[11px] leading-tight text-room-muted">{role === "TEACHER" ? "Teacher" : "Student"}</p>
                    </div>
                </div>
            </div>

            <aside className="flex w-full shrink-0 flex-col border-t border-room-line bg-room-surface px-6 py-6 lg:w-[380px] lg:border-l lg:border-t-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-room-muted">Before you enter</p>
                <h1 className="mt-1 text-xl font-semibold text-room-fg">Check your setup</h1>
                <p className="mt-1 text-sm text-room-muted">You can change both again inside the classroom.</p>

                <div className="mt-4 border-t border-room-line">
                    <SwitchRow
                        label="Camera"
                        hint={camEnabled ? "Others will see you" : "Joining with video off"}
                        on={camEnabled}
                        onToggle={() => setCamEnabled((v) => !v)}
                        icon={camEnabled ? <Video size={20} /> : <IconVideoOff size={20} />}
                    />
                    <SwitchRow
                        label="Microphone"
                        hint={micEnabled ? "Others will hear you" : "Joining muted"}
                        on={micEnabled}
                        onToggle={() => setMicEnabled((v) => !v)}
                        icon={micEnabled ? <Microphone1 size={20} /> : <IconMicrophoneOff size={20} />}
                    />
                </div>

                <div className="mt-auto flex flex-col gap-3 pt-8">
                    <button
                        onClick={() => handleJoin()}
                        className="w-full rounded-md bg-[#F87B1B] py-3 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#E06A0F] focus-visible:ring-2 focus-visible:ring-white"
                    >
                        {joinLabel}
                    </button>
                    <button
                        onClick={() => {
                            setCamEnabled(false);
                            setMicEnabled(false);
                            handleJoin(false, false);
                        }}
                        className="text-sm font-medium text-room-muted underline-offset-4 hover:text-room-fg hover:underline"
                    >
                        Join without camera and microphone
                    </button>
                </div>
            </aside>
        </div>
    );
}
