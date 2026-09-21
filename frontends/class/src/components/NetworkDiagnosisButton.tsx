"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { Switch } from "@/components/ui/FormFields";
import { useDismissable } from "@/hooks/useDismissable";
import { DashboardSquare1, ArrowDownward, ArrowUpward } from "@tailgrids/icons";

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined") return `http://${window.location.hostname}:3101`;
    return "http://localhost:3101";
};

const LOW_BANDWIDTH_STORAGE_KEY = "flextudy-low-bandwidth-mode";
// Mirrors clientRecorder.ts's DEFAULT_VIDEO_BITRATE_BPS (2.5Mbps target) /
// MIN_VIDEO_BITRATE_BPS (0.4Mbps floor) - "recommended" is comfortable
// headroom above the default video target, "minimum" is a bit above the
// hard floor clientRecorder itself will already adapt down to.
const RECOMMENDED_MBPS = 2.5;
const MINIMUM_MBPS = 0.6;
const UPLOAD_TEST_BYTES = 1 * 1024 * 1024;

function speedVerdict(mbps: number | null): { label: string; color: string } {
    if (mbps === null) return { label: "Unknown", color: "#64748B" };
    if (mbps >= RECOMMENDED_MBPS) return { label: "Good", color: "#0ca678" };
    if (mbps >= MINIMUM_MBPS) return { label: "OK - may drop quality", color: "#F59E0B" };
    return { label: "Too slow for smooth video", color: "#e03131" };
}

/**
 * Extracted out of ClassroomControls (was a bottom call-control button, which
 * made no sense next to Mic/Cam/Leave - this is a status/diagnostics concern,
 * not a call control) so it can live in the top toolbar next to the class
 * title/timer/recording badge instead. Same network-test + low-bandwidth-mode
 * logic, unchanged.
 */
export default function NetworkDiagnosisButton({
    authToken = null,
    compact = false,
}: {
    authToken?: string | null;
    /** Icon-only trigger, no visible "Network" label - for a tight top toolbar. */
    compact?: boolean;
}) {
    const { localParticipant } = useLocalParticipant();
    const cameraTracks = useTracks([Track.Source.Camera]);
    const screenShareTracks = useTracks([Track.Source.ScreenShare]);

    const [netOpen, setNetOpen] = useState(false);
    const netRef = useDismissable<HTMLDivElement>(() => setNetOpen(false));
    const [netTesting, setNetTesting] = useState(false);
    const [downMbps, setDownMbps] = useState<number | null>(null);
    const [upMbps, setUpMbps] = useState<number | null>(null);
    const [lowBandwidth, setLowBandwidth] = useState(false);

    useEffect(() => {
        try {
            setLowBandwidth(localStorage.getItem(LOW_BANDWIDTH_STORAGE_KEY) === "1");
        } catch {
            // ignore -- localStorage unavailable (private mode, etc)
        }
    }, []);

    // Own camera/screen-share only -- own mic and everyone's incoming audio
    // are deliberately left alone: audio is ~50-100kbps next to video's
    // 1-2.5Mbps default target, so cutting it saves little bandwidth while
    // making the class actually unusable rather than just lighter.
    useEffect(() => {
        if (!lowBandwidth) return;
        localParticipant.setCameraEnabled(false).catch(() => {});
        localParticipant.setScreenShareEnabled(false).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lowBandwidth]);

    // Unsubscribing from remote camera/screen tracks (not just skipping our
    // own) is what actually saves DOWNLOAD bandwidth for a slow connection --
    // reruns on every track-list change so a participant who joins/publishes
    // AFTER low-bandwidth mode was turned on still gets caught.
    useEffect(() => {
        if (!lowBandwidth) return;
        for (const t of [...cameraTracks, ...screenShareTracks]) {
            if (t.participant.isLocal) continue;
            try {
                (t.publication as any)?.setSubscribed?.(false);
            } catch {
                // ignore
            }
        }
    }, [lowBandwidth, cameraTracks, screenShareTracks]);

    const toggleLowBandwidth = (on: boolean) => {
        setLowBandwidth(on);
        try {
            localStorage.setItem(LOW_BANDWIDTH_STORAGE_KEY, on ? "1" : "0");
        } catch {
            // ignore
        }
        if (!on) {
            for (const t of [...cameraTracks, ...screenShareTracks]) {
                if (t.participant.isLocal) continue;
                try {
                    (t.publication as any)?.setSubscribed?.(true);
                } catch {
                    // ignore
                }
            }
        }
    };

    const runNetworkTest = useCallback(async () => {
        setNetTesting(true);
        setDownMbps(null);
        setUpMbps(null);
        const base = getApiBaseUrl();
        const headers: Record<string, string> = authToken ? { Authorization: `Bearer ${authToken}` } : {};
        try {
            const dStart = performance.now();
            const dRes = await fetch(`${base}/classroom/network-test/download?_=${Date.now()}`, { headers, cache: "no-store" });
            const dBuf = await dRes.arrayBuffer();
            const dSecs = (performance.now() - dStart) / 1000;
            if (dRes.ok && dSecs > 0) setDownMbps((dBuf.byteLength * 8) / dSecs / 1_000_000);
        } catch {
            // leave null -- UI shows "couldn't measure"
        }
        try {
            const payload = new Uint8Array(UPLOAD_TEST_BYTES);
            const uStart = performance.now();
            const uRes = await fetch(`${base}/classroom/network-test/upload`, { method: "POST", headers, body: payload });
            await uRes.json().catch(() => {});
            const uSecs = (performance.now() - uStart) / 1000;
            if (uRes.ok && uSecs > 0) setUpMbps((UPLOAD_TEST_BYTES * 8) / uSecs / 1_000_000);
        } catch {
            // leave null
        }
        setNetTesting(false);
    }, [authToken]);

    return (
        <div className="relative" ref={netRef}>
            <button
                onClick={() => setNetOpen((v) => !v)}
                title="Network diagnosis"
                className={
                    compact
                        ? `flex items-center justify-center h-6 w-6 rounded-lg transition-colors shrink-0 ${lowBandwidth ? "bg-[#F87B1B] text-white" : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"}`
                        : `flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all duration-150 outline-none ${lowBandwidth ? "bg-[#F87B1B] hover:bg-[#e06d0f] text-white shadow-md shadow-[#F87B1B]/30" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"}`
                }
            >
                <DashboardSquare1 size={compact ? 14 : 17} />
                {!compact && <span>Network</span>}
            </button>
            {netOpen && (
                <div
                    className="absolute left-0 mt-2 w-[280px] rounded-xl shadow-lg border p-3.5 z-50 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                >
                    <p className="text-xs font-bold uppercase text-slate-500 mb-1.5">Network diagnosis</p>
                    <div className="flex items-center gap-4 mb-2">
                        <div className="flex items-center gap-1.5">
                            <ArrowDownward size={15} className="text-slate-400" />
                            <div>
                                <p className="text-sm font-semibold">
                                    {downMbps === null ? "-" : `${downMbps.toFixed(1)} Mbps`}
                                </p>
                                <p className="text-[10px]" style={{ color: speedVerdict(downMbps).color }}>
                                    {downMbps === null ? "Not tested" : speedVerdict(downMbps).label}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <ArrowUpward size={15} className="text-slate-400" />
                            <div>
                                <p className="text-sm font-semibold">
                                    {upMbps === null ? "-" : `${upMbps.toFixed(1)} Mbps`}
                                </p>
                                <p className="text-[10px]" style={{ color: speedVerdict(upMbps).color }}>
                                    {upMbps === null ? "Not tested" : speedVerdict(upMbps).label}
                                </p>
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={runNetworkTest}
                        disabled={netTesting}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all disabled:opacity-60"
                    >
                        {netTesting ? <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" /> : <DashboardSquare1 size={14} />}
                        {netTesting ? "Testing…" : "Run test"}
                    </button>
                    <div className="w-full h-px bg-slate-200 dark:bg-slate-700 my-3" />
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold">Low-bandwidth mode</p>
                            <p className="text-[10px] text-slate-500 max-w-[170px]">
                                Turns off cameras + screen-share (yours and everyone else's)
                                to save data. You can still hear and use the whiteboard/chat.
                            </p>
                        </div>
                        <Switch checked={lowBandwidth} onChange={toggleLowBandwidth} />
                    </div>
                </div>
            )}
        </div>
    );
}
