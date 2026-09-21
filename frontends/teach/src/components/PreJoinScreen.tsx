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

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950">
            <div className="w-full max-w-lg mx-4 bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden">
                <div className="px-6 pt-6 pb-4 border-b border-slate-800 flex items-center gap-3">
                    {avatarUrl ? (
                        <img
                            src={avatarUrl}
                            alt={displayName}
                            className="w-10 h-10 rounded-full object-cover"
                        />
                    ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-lg">
                            {displayName.charAt(0).toUpperCase()}
                        </div>
                    )}
                    <div>
                        <p className="text-white font-semibold text-sm">
                            {displayName}
                        </p>
                        <p className="text-slate-400 text-xs">
                            {role === "TEACHER" ? "Teacher" : "Student"}
                        </p>
                    </div>
                </div>

                <div className="relative aspect-video bg-slate-800 flex items-center justify-center">
                    {camEnabled && !camError ? (
                        <video
                            ref={videoRef}
                            autoPlay
                            muted
                            playsInline
                            className="w-full h-full object-cover scale-x-[-1]"
                        />
                    ) : (
                        <div className="flex flex-col items-center gap-3 text-slate-500">
                            <IconVideoOff size={48} />
                            <p className="text-sm">
                                {camError || "Camera is off"}
                            </p>
                        </div>
                    )}

                    <div
                        className={`absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold backdrop-blur-sm transition-all ${micEnabled ? "bg-emerald-500/90 text-white" : "bg-slate-700/90 text-slate-300"}`}
                    >
                        {micEnabled ? (
                            <Microphone1 size={13} />
                        ) : (
                            <IconMicrophoneOff size={13} />
                        )}
                        {micEnabled ? "Mic On" : "Mic Off"}
                    </div>
                </div>

                <div className="px-6 py-5 flex flex-col gap-4">
                    <div className="flex gap-3">
                        <button
                            onClick={() => setCamEnabled((v) => !v)}
                            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold text-sm transition-all ${camEnabled ? "bg-slate-700 text-white hover:bg-slate-600" : "bg-slate-800 text-slate-400 hover:bg-slate-700"}`}
                        >
                            {camEnabled ? (
                                <Video size={16} />
                            ) : (
                                <IconVideoOff size={16} />
                            )}
                            {camEnabled ? "Camera On" : "Camera Off"}
                        </button>

                        <button
                            onClick={() => setMicEnabled((v) => !v)}
                            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-semibold text-sm transition-all ${micEnabled ? "bg-slate-700 text-white hover:bg-slate-600" : "bg-slate-800 text-slate-400 hover:bg-slate-700"}`}
                        >
                            {micEnabled ? (
                                <Microphone1 size={16} />
                            ) : (
                                <IconMicrophoneOff size={16} />
                            )}
                            {micEnabled ? "Mic On" : "Mic Off"}
                        </button>
                    </div>

                    <button
                        onClick={() => handleJoin()}
                        className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition-all shadow-lg shadow-indigo-600/25"
                    >
                        Join Class
                    </button>
                    <button
                        onClick={() => {
                            setCamEnabled(false);
                            setMicEnabled(false);
                            handleJoin(false, false);
                        }}
                        className="w-full py-2.5 rounded-2xl bg-transparent hover:bg-slate-800 text-slate-400 hover:text-slate-300 font-medium text-sm transition-all border border-slate-700"
                    >
                        Join without Camera &amp; Mic
                    </button>
                </div>
            </div>
        </div>
    );
}
