"use client";

import React, {
    useState,
    useEffect,
    useRef,
    useMemo,
    useCallback,
} from "react";
import { rewriteAssetUrl, supabase, getApiBaseUrl, getLoginUrl } from "@/lib/portal";
import { useRouter, useParams } from "next/navigation";
import dynamic from "next/dynamic";

import { Share1, FileTextMultiple, Download1, Trash1, CalendarTime, ClockThree, User2, BarChart2, CertificateBadge1, Paperclip2, InfoTriangle, ArrowLeft, Play as MonitorPlay, Comment1 as MessageSquare, UserMultiple1 as Users, Pin } from "@tailgrids/icons";
import { IconPresentation as Presentation, IconLoader2 as Loader2, IconMaximize as Maximize2, IconMinimize as Minimize2, IconDeviceDesktop as Monitor, IconChalkboard, IconVideoOff, IconVolumeOff, IconMicrophoneOff, IconLayoutSidebarRightCollapse, IconLayoutSidebarRightExpand } from "@tabler/icons-react";
import Navbar from "@/components/Navbar";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";

const Excalidraw = dynamic(
    async () => (await import("@excalidraw/excalidraw")).Excalidraw,
    { ssr: false },
);
import "@excalidraw/excalidraw/index.css";

interface ChatMessage {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    content: string;
    createdAt: string;
    timestamp?: number;
}

interface WhiteboardEvent {
    id: string;
    classId: string;
    sessionId: string;
    eventType: string;
    payloadJsonb: string;
    timestamp: number;
}

interface EnrolledParticipant {
    id: string;
    fullName: string;
    role: string;
}

type SyncedVideoRef = {
    element: HTMLMediaElement;
    trackStartedAt: number;
};

// Ported from frontends/host/src/app/recordings/[classId]/page.tsx - same
// backend endpoint (/whiteboard/replay/:classId, chat-webhook-service) and the
// same track-sync/whiteboard-replay wiring. `validateChatConnection` already
// grants ADMIN unconditional access to this endpoint, so no backend change is
// needed to view any class's recording from here. This admin variant swaps
// host's Navbar/session-handling for admin's own conventions (matching
// src/app/classroom/[classId]/page.tsx, admin's other top-level non-dashboard
// route) and adds a "Details" tab with real attendance/session data - the
// core sync/replay logic below is intentionally left as a bounded port, not a
// rewrite. Replaces an older admin-only draft of this page that predated the
// consolidated /whiteboard/replay/:classId endpoint (no presence/attendance
// data, no empty-state guard, no mic/screen-audio tracks).

// A hard seek on a long recording (dragging the progress bar around) can
// leave the browser needing to fetch + decode a real chunk of the file
// before it has a frame to paint - the <video> just goes black for however
// long that takes, with zero feedback that anything is happening.
//
// Fix is a real buffering lock, not just a spinner: every synced media
// element (video AND audio, pinned AND every grid tile) reports its
// loading state up via `onLoadingChange`, keyed by its own src. The caller
// derives one `isBuffering = loadingKeys.size > 0` flag from that set and
// uses it to freeze the whole replay - the virtual clock stops advancing,
// every element's play() call is withheld, the seek bar and play button
// disable - so nothing can drift out of sync with whatever's still
// loading, and there's never a black frame with no explanation. Each
// component is remounted (via `key={src}` at the call site) whenever the
// active track changes, so `loading` always starts true again for a fresh
// track rather than carrying over stale state.
function VideoWithLoader({
    src,
    innerRef,
    className,
    muted,
    onLoadingChange,
    onDurationChange,
}: {
    src: string;
    innerRef?: (el: HTMLVideoElement | null) => void;
    className?: string;
    muted?: boolean;
    onLoadingChange: (key: string, loading: boolean) => void;
    // Forwarded to the underlying element's native 'durationchange' - the
    // ACTIVE (currently playing) element never otherwise reports its real
    // duration anywhere: the hidden preloader's own onLoadedMetadata fires
    // once with duration=Infinity for client-mode (MediaRecorder) files and
    // never gets a second chance, so trackDurations silently never populates
    // for client-mode segments via any other path. durationchange fires
    // again once real playback resolves the true value.
    onDurationChange?: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
}) {
    const [loading, setLoading] = useState(true);
    // A row can have a real signed URL and a real endedAt (upload genuinely
    // "succeeded") while the file itself is undecodable - confirmed in prod
    // on segments recorded before the MIN_SEGMENT_MS guard existed. Those
    // never get skipped by isRecordingLost (that only fires for endedAt=null
    // rows), so this is the last line of defense: catch the decode failure
    // at the element itself and say so, instead of leaving a silently
    // frozen black tile with the spinner gone and no explanation.
    const [hasError, setHasError] = useState(false);
    const videoElRef = useRef<HTMLVideoElement | null>(null);
    // A transient stall (CloudFront cache miss on this exact signed URL's
    // first byte-range fetch, brief network blip) used to trip the same
    // permanent hasError as a genuinely corrupt file - one bad moment on a
    // perfectly good recording meant a black tile for the rest of playback,
    // with no way to recover short of a full page reload. Retry the same
    // signed URL (still valid for its full TTL) a few times with backoff
    // before giving up for real.
    const retryCountRef = useRef(0);
    const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const MAX_RETRIES = 3;
    useEffect(() => {
        onLoadingChange(src, true);
        return () => {
            onLoadingChange(src, false);
            if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const setBoth = (v: boolean) => {
        setLoading(v);
        onLoadingChange(src, v);
    };
    // Same self-heal as the parent-level reconciliation poll, but scoped to
    // this element's own local spinner overlay - confirmed via screenshot
    // that the global lock clearing (parent poll) does NOT also clear this
    // component's own `loading` state, since that's only ever set false by
    // markReady()'s discrete event chain. Poll this element's own readyState
    // directly so the spinner can't outlive the actual data being there.
    useEffect(() => {
        const interval = setInterval(() => {
            const el = videoElRef.current;
            if (el && el.readyState >= 3) setBoth(false);
        }, 500);
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // canPlay/playing/loadedData only guarantee the browser has enough
    // BUFFERED data to start - confirmed on real S3 files after a big seek
    // that the decoder can still take a visible extra beat to actually
    // paint a frame, showing a plain black rectangle with the spinner
    // already gone (worse than the spinner, since there's no "still
    // working" signal at all). requestVideoFrameCallback fires exactly
    // when a frame is truly ready to be presented, not just bufferable -
    // wait for that instead of clearing immediately. Falls back to the
    // old immediate-clear behavior on browsers without it (e.g. Firefox).
    const markReady = () => {
        // A real frame actually rendering means the stall/error is over -
        // give a later transient blip its own full retry budget instead of
        // staying permanently exhausted from an earlier, already-recovered one.
        retryCountRef.current = 0;
        const el = videoElRef.current;
        if (el && typeof (el as any).requestVideoFrameCallback === 'function') {
            (el as any).requestVideoFrameCallback(() => setBoth(false));
        } else {
            setBoth(false);
        }
    };
    return (
        <>
            <video
                ref={(el) => {
                    videoElRef.current = el;
                    innerRef?.(el);
                }}
                src={src}
                playsInline
                muted={muted}
                className={className}
                onWaiting={() => setBoth(true)}
                onSeeking={() => setBoth(true)}
                onCanPlay={markReady}
                onPlaying={markReady}
                onLoadedData={markReady}
                onDurationChange={onDurationChange}
                // A genuine playback error (bad/interrupted byte-range read,
                // corrupt segment, etc - confirmed reproducible under rapid
                // scrubbing) previously left `loading` stuck true forever:
                // none of onCanPlay/onPlaying/onLoadedData ever fire again
                // for a permanently-errored element, so the whole replay's
                // buffering lock would never release. Treat error the same
                // as "done loading" so one bad track can't freeze everyone.
                onError={() => {
                    const el = videoElRef.current;
                    if (retryCountRef.current < MAX_RETRIES && el) {
                        const attempt = retryCountRef.current;
                        retryCountRef.current += 1;
                        setBoth(true);
                        retryTimeoutRef.current = setTimeout(() => {
                            el.load();
                        }, 1000 * Math.pow(2, attempt)); // 1s, 2s, 4s
                        return;
                    }
                    setBoth(false);
                    setHasError(true);
                }}
            />
            {loading && !hasError && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 pointer-events-none z-10">
                    <Loader2 size={22} className="animate-spin text-white/90" />
                </div>
            )}
            {hasError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/80 text-amber-400 z-10 px-2 text-center">
                    <InfoTriangle size={20} />
                    <span className="text-[11px] font-semibold">
                        Recording unavailable
                    </span>
                </div>
            )}
        </>
    );
}

// No visual overlay (nothing to show for audio) - exists purely to report
// buffering state into the same shared lock VideoWithLoader feeds.
// One AudioContext for the whole page -- browsers cap how many can exist
// concurrently, and every AudioWithLoader instance that wants real amplitude
// detection (onSpeakingChange) shares this one rather than creating its own.
let sharedAudioContext: AudioContext | null = null;

function AudioWithLoader({
    src,
    innerRef,
    onLoadingChange,
    onDurationChange,
    onSpeakingChange,
}: {
    src: string;
    innerRef?: (el: HTMLAudioElement | null) => void;
    onLoadingChange: (key: string, loading: boolean) => void;
    // See VideoWithLoader's identical prop for why this is needed.
    onDurationChange?: (e: React.SyntheticEvent<HTMLAudioElement>) => void;
    // Real per-frame amplitude detection off this exact element's decoded
    // audio (a Web Audio AnalyserNode on the live <audio>, not a fake/random
    // animation) -- lets a tile's equalizer only actually animate while the
    // track is genuinely audible above a speaking threshold, same intent as
    // LiveKit's own useIsSpeaking for the live classroom.
    onSpeakingChange?: (isSpeaking: boolean) => void;
}) {
    const retryCountRef = useRef(0);
    const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const MAX_RETRIES = 3;
    const onSpeakingChangeRef = useRef(onSpeakingChange);
    onSpeakingChangeRef.current = onSpeakingChange;
    useEffect(() => {
        onLoadingChange(src, true);
        return () => {
            onLoadingChange(src, false);
            if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const audioElRef = useRef<HTMLAudioElement | null>(null);
    useEffect(() => {
        if (!onSpeakingChangeRef.current) return;
        const el = audioElRef.current;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!el || !AudioCtx) return;
        const ctx = sharedAudioContext ?? (sharedAudioContext = new AudioCtx());
        let source: MediaElementAudioSourceNode;
        try {
            // Throws if this exact <audio> element already has a source node
            // (shouldn't happen -- every call site keys AudioWithLoader by
            // src, so a fresh element mounts per track -- bail safely if it
            // ever does rather than crash the whole tile).
            source = ctx.createMediaElementSource(el);
        } catch {
            return;
        }
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        // MUST connect through to destination -- createMediaElementSource
        // routes the element's ENTIRE audio output through the Web Audio
        // graph; skip this and the track goes silent.
        source.connect(analyser);
        analyser.connect(ctx.destination);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        // Byte time-domain data is centered at 128; RMS deviation from that
        // center is the amplitude. ~10-15 is a reasonable "someone's
        // actually talking, not just room noise/silence" floor at typical
        // recording levels -- tunable if it reads as too sensitive/dead.
        const SPEAKING_RMS_THRESHOLD = 12;
        let wasSpeaking = false;
        let raf: number;
        const tick = () => {
            analyser.getByteTimeDomainData(dataArray);
            let sumSquares = 0;
            for (let i = 0; i < dataArray.length; i++) {
                const v = dataArray[i] - 128;
                sumSquares += v * v;
            }
            const rms = Math.sqrt(sumSquares / dataArray.length);
            const speaking = rms > SPEAKING_RMS_THRESHOLD;
            if (speaking !== wasSpeaking) {
                wasSpeaking = speaking;
                onSpeakingChangeRef.current?.(speaking);
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => {
            cancelAnimationFrame(raf);
            try { source.disconnect(); analyser.disconnect(); } catch {}
            if (wasSpeaking) onSpeakingChangeRef.current?.(false);
        };
        // Mount-once per fresh element (see the src-keyed remount note above) --
        // onSpeakingChange itself is read via the ref, not a dependency, so a
        // new inline callback identity every render doesn't re-run this setup
        // and re-trigger the "already has a source node" throw.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
        <audio
            ref={(el) => {
                audioElRef.current = el;
                innerRef?.(el);
            }}
            src={src}
            // Without this, connecting the AnalyserNode to a cross-origin
            // <audio> element (S3) still plays audio fine but silently
            // TAINTS the graph -- getByteTimeDomainData reads back a
            // constant/silent buffer forever, no error, no console warning.
            // The bucket's CORS config already allows GET from every
            // frontend origin (verified), so this doesn't change whether
            // playback itself works, only whether analysis can see real data.
            crossOrigin="anonymous"
            playsInline
            onWaiting={() => onLoadingChange(src, true)}
            onSeeking={() => onLoadingChange(src, true)}
            onCanPlay={() => { retryCountRef.current = 0; onLoadingChange(src, false); }}
            onPlaying={() => { retryCountRef.current = 0; onLoadingChange(src, false); }}
            onLoadedData={() => { retryCountRef.current = 0; onLoadingChange(src, false); }}
            onError={(e) => {
                const el = e.currentTarget;
                if (retryCountRef.current < MAX_RETRIES) {
                    const attempt = retryCountRef.current;
                    retryCountRef.current += 1;
                    onLoadingChange(src, true);
                    retryTimeoutRef.current = setTimeout(() => el.load(), 1000 * Math.pow(2, attempt));
                    return;
                }
                onLoadingChange(src, false);
            }}
            onDurationChange={onDurationChange}
        />
    );
}

// Purely decorative -- a real per-frame amplitude readout would need a
// dedicated AnalyserNode wired to this exact <audio> element per tile,
// which is a lot of surface area to add across every replay tile just for
// a visual. Bars are staggered/randomized so tiles don't all pulse in
// lockstep, close enough to read as "this mic is live" like a real
// classroom app's talking indicator.
// Bars only actually bounce while `isSpeaking` is true -- driven by
// AudioWithLoader's real AnalyserNode readout on the actual playing audio
// element, same as the live classroom's useIsSpeaking-gated AudioWaveform.
// Sitting flat (not hidden) while quiet still signals "this track has live
// audio, nobody's just talking right now" rather than showing nothing.
function AudioEqualizerBars({ isSpeaking }: { isSpeaking: boolean }) {
    const heights = React.useMemo(
        () => Array.from({ length: 4 }, () => 0.6 + Math.random() * 0.8),
        [],
    );
    return (
        <div className="flex items-end gap-[3px] h-4" aria-hidden>
            {heights.map((h, i) => (
                <span
                    key={i}
                    className="w-[3px] rounded-full bg-emerald-500 dark:bg-emerald-400"
                    style={{
                        height: "100%",
                        animation: isSpeaking ? `eq-bounce ${0.6 + h * 0.3}s ease-in-out ${i * 0.09}s infinite` : "none",
                        transform: isSpeaking ? undefined : "scaleY(0.25)",
                        transition: "transform 0.15s ease-out",
                        transformOrigin: "bottom",
                    }}
                />
            ))}
            <style jsx>{`
                @keyframes eq-bounce {
                    0%, 100% { transform: scaleY(0.25); }
                    50% { transform: scaleY(1); }
                }
            `}</style>
        </div>
    );
}

export default function AdminRecordingPlayer() {
    const router = useRouter();
    const { classId } = useParams() as { classId: string };
    const { colorScheme } = useMantineColorScheme();
    const notifications = useNotifications();

    const [session, setSession] = useState<any>(null);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const handleDeleteRecording = async () => {
        setDeleting(true);
        try {
            const apiBase = getApiBaseUrl();
            const res = await fetch(`${apiBase}/admin/recordings/${classId}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${session?.access_token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.success === false) {
                throw new Error(data.error || "Failed to delete recording.");
            }
            notifications.show({ title: "Recording deleted", message: "Recording assets have been removed.", color: "green" });
            router.push("/recordings");
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
            setDeleteModalOpen(false);
        }
    };
    const [loading, setLoading] = useState(true);
    const [classInfo, setClassInfo] = useState<any>(null);
    const [recordings, setRecordings] = useState<any[]>([]);
    // Client-mode-only: {identity, trackType} pairs the backend confirms have
    // an unresolved CLIENT_RECORDING_LOST incident - see loadReplayData below.
    const [lostRecordings, setLostRecordings] = useState<
        { identity: string; trackType: string | null }[]
    >([]);
    // Per-identity+trackKind human reason for a lost track, sourced from
    // client_diagnostics (CLIENT_RECORDING_JOB_ABANDONED etc) -- separate
    // from lostRecordings above (which only proves a track IS lost, via
    // recording_incidents, not why). Enriches the generic "This part wasn't
    // recorded" label with the actual cause when one was reported.
    const [diagnosticReasons, setDiagnosticReasons] = useState<Map<string, string>>(new Map());
    const [enrolledParticipants, setEnrolledParticipants] = useState<
        EnrolledParticipant[]
    >([]);

    // Whiteboard history is fetched windowed (like video buffering) instead of
    // all-at-once - a single heavily-drawn class's full history can reach into
    // the GB range (each EXCALIDRAW_SYNC is a full-scene snapshot, not a diff)
    // and pulling that in one response OOM-crashed the whole EC2 box, not just
    // this app (2026-08-22 incident). loadedWhiteboardEvents accumulates every
    // window fetched so far (deduped by id); loadedRangesRef tracks which
    // [fromMs,toMs) spans are already covered so re-scrubbing within a loaded
    // window never re-fetches.
    const [allWhiteboardEvents, setAllWhiteboardEvents] = useState<
        WhiteboardEvent[]
    >([]);
    const loadedRangesRef = useRef<{ from: number; to: number }[]>([]);
    const pendingWindowFetchRef = useRef<Set<string>>(new Set());
    const WHITEBOARD_WINDOW_MS = 120_000;
    const [allChatMessages, setAllChatMessages] = useState<ChatMessage[]>([]);
    const [allPresenceEvents, setAllPresenceEvents] = useState<
        { userId: string; name: string; event: "joined" | "left"; timestamp: number }[]
    >([]);

    const [sessionStart, setSessionStart] = useState<number | null>(null);
    const [currentTime, setCurrentTime] = useState<number>(0);
    // Read by the stuck-buffering watchdog below - that effect must NOT
    // depend on `currentTime` directly (it changes every ~100ms during
    // playback via the play-loop tick, which would tear down and recreate
    // the watchdog's setInterval before its 500ms ever elapses, so the
    // interval callback - and the pre-existing 8s force-clear inside it -
    // would never fire at all). Confirmed live: adding currentTime to that
    // effect's deps silently killed the watchdog entirely, not just the
    // new nudge logic.
    const currentTimeRef = useRef(currentTime);
    currentTimeRef.current = currentTime;
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Esc always exits fullscreen, alongside the visible close button.
    useEffect(() => {
        if (!isFullscreen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsFullscreen(false);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isFullscreen]);
    const [activeTab, setActiveTab] = useState<"people" | "chat" | "details" | "polls">(
        "details",
    );
    // Hides the sidebar entirely, giving the player pane the full width -
    // see TeacherClassroom.tsx's identical toggle.
    const [isMaximized, setIsMaximized] = useState(false);
    // Draggable width for the same sidebar, independent of the hide toggle above.
    const [sidebarWidth, setSidebarWidth] = useState(320);
    const sidebarResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
    const handleSidebarResizeStart = useCallback((e: React.PointerEvent) => {
        e.preventDefault();
        sidebarResizeRef.current = { startX: e.clientX, startWidth: sidebarWidth };
        const onMove = (ev: PointerEvent) => {
            if (!sidebarResizeRef.current) return;
            const delta = sidebarResizeRef.current.startX - ev.clientX;
            const raw = sidebarResizeRef.current.startWidth + delta;
            if (raw < 240) {
                setIsMaximized(true);
                return;
            }
            setIsMaximized(false);
            setSidebarWidth(Math.min(480, Math.max(260, raw)));
        };
        const onUp = () => {
            sidebarResizeRef.current = null;
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
    }, [sidebarWidth]);
    const [allPolls, setAllPolls] = useState<
        {
            id: string;
            questionText: string;
            startedAt: number;
            closesAt: number;
            closedAt: number | null;
            top10: { rank: number; studentId: string; name: string; isCorrect: boolean; timeTakenMs: number }[];
            totalSubmissions: number;
        }[]
    >([]);
    const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);

    // Track durations stored in state so we don't rely on the DB
    const [trackDurations, setTrackDurations] = useState<
        Record<string, number>
    >({});
    // Guards the force-duration-resolve trick in handleLoadedMetadata below
    // against retrying the same URL forever if it genuinely never resolves.
    const durationResolveAttemptedRef = useRef<Set<string>>(new Set());

    const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);
    const [boardEnabled, setBoardEnabled] = useState(true);

    const videoRef = useRef<HTMLMediaElement | null>(null); // Pinned View
    const pinnedVideoStartedAtRef = useRef<number | null>(null);
    const participantVideoRefs = useRef<Map<string, SyncedVideoRef>>(new Map());
    const chatBottomRef = useRef<HTMLDivElement | null>(null);
    // null sentinel forces a full resync on the very first run after each session
    // load (see the whiteboard-sync effect below) - without it, the initial tick's
    // interval math (currentTime=0, lastTime=0) collapses to an impossible ">0 && <=0"
    // window and silently skips loading whatever whiteboard state exists at t=0.
    const lastTimeRef = useRef<number | null>(null);
    // Reconstructed scene state, keyed by element id - an EXCALIDRAW_SYNC event
    // replaces this wholesale (it's a full-scene keyframe), an EXCALIDRAW_DIFF
    // event merges its (changed-only) elements into it. Persists across ticks
    // so continuous playback only ever merges the handful of new events since
    // the last tick instead of re-walking history every 100ms; a scrub rebuilds
    // it from scratch (nearest keyframe + diffs since) exactly once.
    const sceneElementsMapRef = useRef<Map<string, any>>(new Map());
    // See the isScrub/dataGrew comment below for why these exist.
    const lastEventCountRef = useRef(0);
    const sceneSeededRef = useRef(false);

    const [isPlaying, setIsPlaying] = useState(false);
    const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
    const [hoverTime, setHoverTime] = useState<number | null>(null);
    const [hoverFrac, setHoverFrac] = useState(0);
    const [totalDuration, setTotalDuration] = useState<number>(0);

    // Global buffering lock - every currently-mounted synced media element
    // (video AND audio, pinned AND every grid tile) reports into this set via
    // VideoWithLoader/AudioWithLoader's onLoadingChange, keyed by its own src.
    // `isBuffering` is true whenever ANY of them is stalled, and gates the
    // virtual clock + play() calls + seek bar + play button below - the whole
    // replay freezes together rather than letting some tracks race ahead of
    // whichever one is still loading.
    const [loadingKeys, setLoadingKeys] = useState<Set<string>>(new Set());
    // When each currently-loading key first went true - lets the stuck-key
    // watchdog below force-clear a key that's been "loading" for way too
    // long (confirmed in prod: a track whose S3 object exists but is
    // undecodable can leave the browser's own error event never firing in
    // some edge cases, stranding this lock true forever and freezing
    // playback for every OTHER track on the page too, not just the bad one).
    const loadingSinceRef = useRef<Map<string, number>>(new Map());
    const handleLoadingChange = useCallback((key: string, isLoading: boolean) => {
        // Only stamp the FIRST transition to loading -- onWaiting/onSeeking
        // can refire repeatedly while genuinely stalled, and re-stamping on
        // every one of those would keep resetting the clock, so the 8s
        // watchdog below would never actually elapse (confirmed live: a
        // real stalled track stayed frozen well past 8s until this fix).
        if (isLoading) {
            if (!loadingSinceRef.current.has(key)) loadingSinceRef.current.set(key, Date.now());
        }
        else loadingSinceRef.current.delete(key);
        setLoadingKeys((prev) => {
            const has = prev.has(key);
            if (isLoading === has) return prev;
            const next = new Set(prev);
            if (isLoading) next.add(key);
            else next.delete(key);
            return next;
        });
    }, []);
    const isBuffering = loadingKeys.size > 0;

    // Which audio URLs are currently reading above the speaking threshold
    // (real AnalyserNode readout, see AudioWithLoader) -- gates
    // AudioEqualizerBars so it only actually animates while genuinely
    // audible, same pattern as loadingKeys/handleLoadingChange above.
    const [speakingKeys, setSpeakingKeys] = useState<Set<string>>(new Set());
    const handleSpeakingChange = useCallback((key: string, isSpeaking: boolean) => {
        setSpeakingKeys((prev) => {
            const has = prev.has(key);
            if (isSpeaking === has) return prev;
            const next = new Set(prev);
            if (isSpeaking) next.add(key);
            else next.delete(key);
            return next;
        });
    }, []);

    const syncVideoToTimeline = useCallback(
        (video: HTMLMediaElement, trackStartedAt: number) => {
            if (!sessionStart) return;
            const localTime =
                currentTime - (trackStartedAt - sessionStart) / 1000;

            if (localTime < 0) {
                video.pause();
                return;
            }

            const duration = Number.isFinite(video.duration)
                ? video.duration
                : Infinity;
            if (localTime > duration + 0.25) {
                video.pause();
                return;
            }

            const targetTime =
                duration === Infinity
                    ? localTime
                    : Math.min(localTime, duration);
            // Widened from a flat 0.3s and gated to only fire when NOT
            // currently mid-playback-at-speed: forcing a hard `currentTime`
            // seek is a real decode-from-keyframe operation, and correcting
            // on every ~100ms tick's tiny sub-threshold drift - which got
            // more frequent at 1.5x/2x, since the interval clock and the
            // video's own playbackRate-driven clock never advance in
            // perfect lockstep - is exactly what showed up as "bad quality"
            // (constant micro-stutter/re-decode) at higher speeds. While
            // actively playing (and not buffering), let native playbackRate
            // do the work and only step in for a real desync; scrubbing
            // (paused) still corrects tightly for accurate frame-stepping.
            const driftThreshold = isPlaying ? 1 : 0.3;
            // Confirmed via isolated testing against the real S3 files: setting
            // `currentTime` to a large offset on a completely fresh element
            // (readyState HAVE_NOTHING, no metadata loaded yet) - which happens
            // on every mount, since this effect fires immediately with whatever
            // the virtual clock already is - reliably wedges Chrome's demuxer
            // into a permanent MEDIA_ELEMENT_ERROR for these multi-hundred-MB
            // remote files. The identical element loaded plainly (src set, no
            // premature seek) works perfectly. Wait for at least HAVE_METADATA
            // (readyState > 0) before issuing any seek - the element loads from
            // 0 in the meantime, and this effect re-fires on the next tick once
            // metadata is available to correct the position then.
            if (video.readyState > 0 && Math.abs(video.currentTime - targetTime) > driftThreshold)
                video.currentTime = targetTime;
            video.playbackRate = playbackSpeed;
            if (isPlaying && !isBuffering) video.play().catch(() => {});
            else video.pause();
        },
        [currentTime, isPlaying, isBuffering, playbackSpeed, sessionStart],
    );

    // Sync individual files against the room timeline using each track's start offset.
    useEffect(() => {
        if (videoRef.current && pinnedVideoStartedAtRef.current) {
            syncVideoToTimeline(
                videoRef.current,
                pinnedVideoStartedAtRef.current,
            );
        }

        participantVideoRefs.current.forEach(({ element, trackStartedAt }) => {
            syncVideoToTimeline(element, trackStartedAt);
        });
    }, [syncVideoToTimeline]);

    // Safety net for the buffering lock: VideoWithLoader/AudioWithLoader only
    // clear their `loadingKeys` entry from discrete onWaiting/onSeeking →
    // onCanPlay/onPlaying/onLoadedData event pairs. Confirmed via screenshot
    // that this can strand a key permanently `true` - the element's own
    // readyState genuinely reaches HAVE_FUTURE_DATA (real frame rendered,
    // playback works), but no matching resolve event ever fires for it
    // (e.g. a `waiting` fired while paused, and nothing later calls .play()
    // to trigger `playing`) - leaving the whole replay's "Buffering…" lock
    // stuck forever even though the track is actually ready. Poll every
    // 500ms and CLEAR any stuck-true key once readyState confirms the data
    // is really there. Deliberately one-directional - only ever clears,
    // never sets - because setting loading=true from here fed back into
    // `isBuffering` blocking `video.play()` in syncVideoToTimeline, and
    // Chrome throttles further buffering on a paused element: a real
    // self-inflicted deadlock, confirmed by an element getting stuck at
    // readyState 1 (never progressing) once this polled proactively.
    useEffect(() => {
        const STUCK_LOADING_MS = 8000;
        const STUCK_NUDGE_MS = 12000;
        const NUDGE_SECONDS = 3;
        // A brief gap this long or shorter doesn't count as "buffering
        // genuinely over" - see bufferingSince's doc comment below for why.
        const BUFFERING_GRACE_MS = 1000;
        // Plain closure variables, not refs - this effect's interval
        // callback is created once (on mount) and reused every 500ms tick
        // for the effect's whole lifetime, so a normal closure already
        // persists correctly across ticks with no re-render involved.
        let bufferingSince: number | null = null;
        let emptySince: number | null = null;

        const interval = setInterval(() => {
            const check = (el: HTMLMediaElement | null | undefined) => {
                if (!el || !el.src) return;
                if (el.readyState >= 3) handleLoadingChange(el.src, false);
            };
            check(videoRef.current);
            participantVideoRefs.current.forEach(({ element }) => check(element));

            // Ultimate backstop: readyState-independent. A key that's been
            // "loading" this long isn't coming back on its own (dead
            // network, a source the browser silently never resolves,
            // whatever) - force it clear so this one track can't hold every
            // other tile's playback hostage forever. One-directional same as
            // above, same self-inflicted-deadlock reasoning.
            const now = Date.now();
            for (const [key, since] of loadingSinceRef.current) {
                if (now - since > STUCK_LOADING_MS) {
                    console.warn(`[Recordings] Force-clearing stuck buffering lock for ${key.slice(0, 80)}`);
                    handleLoadingChange(key, false);
                }
            }

            // Product-level workaround, independent of whatever's actually
            // causing the stall (undecodable segment, a genuinely cold
            // CloudFront cache on a rarely-viewed recording, a boundary edge
            // case in pickActive's active-window math - all three produce
            // the identical symptom: stuck "Buffering…" at the same
            // position, not progressing even after the lock above clears).
            // Clearing the lock alone doesn't help if whatever's jammed at
            // THIS exact position immediately re-requests and re-stalls -
            // jump the playhead itself past the bad spot so the player has
            // to re-evaluate pickActive against a materially different
            // position instead of retrying the same one forever.
            //
            // Gated on how long loadingSinceRef.current (read live here,
            // not via React state - sidesteps any stale-closure risk) has
            // been continuously non-empty, NOT any single key's own
            // timestamp. Confirmed live this distinction matters: a "stuck"
            // recording doesn't hold one key loading=true continuously - it
            // can rapidly churn (an element unmounts/remounts, briefly
            // reporting false then true again with a fresh per-key
            // timestamp) while the user-visible spinner never actually goes
            // away. An EARLIER version of this fix tried tracking the
            // aggregate duration via a ref updated inside the
            // loadingKeys state setter - same bug in a different shape:
            // the instant the churn produced a genuine (even if
            // sub-500ms) empty gap, that ref reset to null right along
            // with it. BUFFERING_GRACE_MS tolerates a brief empty gap
            // (up to ~2 poll ticks) without resetting, so only a gap
            // that's actually real ends the streak.
            if (loadingSinceRef.current.size > 0) {
                emptySince = null;
                if (bufferingSince === null) bufferingSince = now;
            } else {
                if (emptySince === null) emptySince = now;
                if (bufferingSince !== null && now - emptySince > BUFFERING_GRACE_MS) {
                    bufferingSince = null;
                }
            }

            if (bufferingSince !== null && now - bufferingSince > STUCK_NUDGE_MS) {
                bufferingSince = null;
                loadingSinceRef.current.clear();
                setLoadingKeys(new Set());
                // Nudging into the last few seconds would just land back
                // at (or past) totalDuration and immediately re-stall
                // with nowhere left to skip to - same trap, infinite
                // loop, just at the very end instead of mid-recording.
                // Treat that case as having genuinely reached the end
                // (same as the normal playback-complete path below)
                // instead of nudging into nothing.
                if (currentTimeRef.current + NUDGE_SECONDS >= totalDuration) {
                    console.warn('[Recordings] Playback stuck past', STUCK_NUDGE_MS, 'ms near the end - stopping instead of nudging into nothing');
                    setIsPlaying(false);
                    setCurrentTime(totalDuration);
                } else {
                    console.warn('[Recordings] Playback stuck past', STUCK_NUDGE_MS, 'ms - auto-advancing', NUDGE_SECONDS, 's to skip past it');
                    setCurrentTime(currentTimeRef.current + NUDGE_SECONDS);
                }
            }
        }, 500);
        return () => clearInterval(interval);
    }, [handleLoadingChange, totalDuration]);

    const rewriteUrl = (url: string) => {
        return rewriteAssetUrl(url);
    };

    const participants = useMemo(() => {
        const pMap = new Map();

        const findRecs = (participantId: string, role: string) => {
            // LiveKit participant identities (and therefore class_recordings.identity)
            // are always `${user.id}-${role}[_[trackType]]` - matching by a derived
            // display-name prefix here never lined up with that and meant recordings
            // silently never matched any participant. Match by the real user ID instead.
            const roleStr = role.toLowerCase();
            const identPrefix = `${participantId.toLowerCase()}-${roleStr}`;

            // Economy-mode jobs are one combined class-wide recording, not
            // per-participant - clientRecorder.ts enqueues them under a fixed
            // synthetic identity (ECONOMY_JOB_IDENTITY = "class-recording",
            // stored as "class-recording_[economy]"), which never starts with
            // any real `${userId}-${role}` prefix. Attach it to the teacher's
            // tile (it's their screenshare) rather than dropping it entirely.
            const matchesParticipant = (r: { identity?: string | null }) => {
                const ident = (r.identity || "").toLowerCase();
                if (roleStr === "teacher" && ident.startsWith("class-recording_["))
                    return true;
                return ident.startsWith(identPrefix);
            };

            const resolveTrackKind = (r: {
                identity?: string | null;
                trackType?: string;
                type?: string;
                url?: string;
            }) => {
                // The backend's /whiteboard/replay/:classId already resolves this and
                // sends it as `type` (camera/microphone/screen/screen_audio, or the
                // legacy PARTICIPANT/COMPOSITE) - `trackType` isn't actually a field on
                // this payload, accept either name defensively.
                const tt = (r.trackType || r.type || "").toLowerCase();
                if (tt === "camera" || tt === "cam") return "camera";
                // Economy-mode's single job already muxes the mixed
                // teacher+student audio into the same file as the
                // screenshare video (see economyAudioMixer.ts) - treat it as
                // the "screen" track, no separate screen_audio/mic track
                // ever exists for it.
                if (tt === "screen" || tt === "screen_share" || tt === "economy") return "screen";
                if (tt === "microphone" || tt === "mic") return "microphone";
                if (tt === "screen_audio") return "screen_audio";
                if (tt === "participant" || r.type === "PARTICIPANT")
                    return "camera";

                const ident = (r.identity || "").toLowerCase();
                if (
                    ident.includes("_[screen_audio]") ||
                    ident.includes(" [screen_audio]")
                )
                    return "screen_audio";
                if (
                    ident.includes("_[screen]") ||
                    ident.includes(" [screen]") ||
                    ident.includes("screen_share")
                )
                    return "screen";
                if (
                    ident.includes("_[camera]") ||
                    ident.includes("_[cam]") ||
                    ident.includes(" [camera]") ||
                    ident.includes(" [cam]")
                )
                    return "camera";
                if (
                    ident.includes("_[microphone]") ||
                    ident.includes("_[mic]")
                )
                    return "microphone";

                const urlMatch = (r.url || "").match(
                    /-(camera|screen|screen_share|microphone|screen_audio)-\d+\.(mp4|webm|ogg)/i,
                );
                if (urlMatch?.[1]) {
                    const tag = urlMatch[1].toLowerCase();
                    return tag === "screen_share" ? "screen" : tag;
                }
                return null;
            };

            const participantRecordings = recordings.filter(matchesParticipant);

            const cameraTracks = participantRecordings
                .filter((r) => resolveTrackKind(r) === "camera")
                .map((r) => ({ ...r, url: rewriteUrl(r.url) }))
                .sort(
                    (a: any, b: any) => (a.startedAt || 0) - (b.startedAt || 0),
                );

            const screenTracks = participantRecordings
                .filter((r) => resolveTrackKind(r) === "screen")
                .map((r) => ({ ...r, url: rewriteUrl(r.url) }))
                .sort(
                    (a: any, b: any) => (a.startedAt || 0) - (b.startedAt || 0),
                );

            const micTracks = participantRecordings
                .filter((r) => resolveTrackKind(r) === "microphone")
                .map((r) => ({ ...r, url: rewriteUrl(r.url) }))
                .sort(
                    (a: any, b: any) => (a.startedAt || 0) - (b.startedAt || 0),
                );

            const screenAudioTracks = participantRecordings
                .filter((r) => resolveTrackKind(r) === "screen_audio")
                .map((r) => ({ ...r, url: rewriteUrl(r.url) }))
                .sort(
                    (a: any, b: any) => (a.startedAt || 0) - (b.startedAt || 0),
                );

            return { cameraTracks, screenTracks, micTracks, screenAudioTracks };
        };

        if (classInfo?.teacherId) {
            const name = classInfo.teacherName || "Teacher";
            const recs = findRecs(classInfo.teacherId, "TEACHER");
            pMap.set(classInfo.teacherId, {
                id: classInfo.teacherId,
                name,
                role: "TEACHER",
                cameraTracks: recs.cameraTracks,
                screenTracks: recs.screenTracks,
                micTracks: recs.micTracks,
                screenAudioTracks: recs.screenAudioTracks,
            });
        }
        enrolledParticipants.forEach((p: any) => {
            if (!pMap.has(p.id)) {
                const role = p.role || "STUDENT";
                const recs = findRecs(p.id, role);
                pMap.set(p.id, {
                    id: p.id,
                    name: p.fullName,
                    role,
                    cameraTracks: recs.cameraTracks,
                    screenTracks: recs.screenTracks,
                    micTracks: recs.micTracks,
                    screenAudioTracks: recs.screenAudioTracks,
                });
            }
        });
        return Array.from(pMap.values()).sort((a, b) =>
            a.role === "TEACHER" ? -1 : b.role === "TEACHER" ? 1 : 0,
        );
    }, [classInfo, enrolledParticipants, recordings]);

    const visiblePoll = useMemo(() => {
        if (!sessionStart) return null;
        const atMs = sessionStart + currentTime * 1000;
        return allPolls.find((p) => atMs >= p.startedAt && atMs <= (p.closedAt || p.closesAt)) || null;
    }, [allPolls, sessionStart, currentTime]);

    // Turns join/left presence events into per-user [start, end] windows (in
    // absolute ms) so the replay can show a placeholder tile for exactly when
    // someone was actually in the room, even if none of their tracks ever got
    // recorded. Also reused below (attendanceRows) to compute real per-student
    // connected duration for the admin "Attendance" panel.
    const presenceIntervals = useMemo(() => {
        const byUser = new Map<string, typeof allPresenceEvents>();
        for (const e of allPresenceEvents) {
            if (!byUser.has(e.userId)) byUser.set(e.userId, []);
            byUser.get(e.userId)!.push(e);
        }
        const map = new Map<string, { start: number; end: number }[]>();
        byUser.forEach((events, userId) => {
            const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp);
            const intervals: { start: number; end: number }[] = [];
            let openStart: number | null = null;
            for (const e of sorted) {
                if (e.event === "joined") {
                    if (openStart === null) openStart = e.timestamp;
                } else if (e.event === "left" && openStart !== null) {
                    intervals.push({ start: openStart, end: e.timestamp });
                    openStart = null;
                }
            }
            // No matching "left" (still connected, or the leave event was lost to a
            // crash/tab-close) - stay present through the end of the replay rather
            // than vanishing.
            if (openStart !== null) intervals.push({ start: openStart, end: Infinity });
            map.set(userId, intervals);
        });
        return map;
    }, [allPresenceEvents]);

    // `lostRecordings[].identity` is the bare LiveKit identity
    // (`${userId}-teacher`/`-student`); `participants[].id` is just the raw
    // user id - strip the role suffix to match.
    const lostRecordingKeys = useMemo(() => {
        const set = new Set<string>();
        for (const l of lostRecordings) {
            const userId = l.identity.replace(/-teacher$|-student$/i, "").toLowerCase();
            set.add(`${userId}:${(l.trackType || "").toLowerCase()}`);
        }
        return set;
    }, [lostRecordings]);
    const isRecordingLost = useCallback(
        (userId: string, trackKind: string) =>
            lostRecordingKeys.has(`${userId.toLowerCase()}:${trackKind.toLowerCase()}`),
        [lostRecordingKeys],
    );

    // isRecordingLost is a blanket per-identity+trackType flag with no time
    // dimension -- once ANY unresolved incident exists (even a stale one from
    // the abandoned-class watchdog logging a dangling-but-actually-fine
    // segment, e.g. a normal camera toggle-off that just never got its
    // endedAt stamped before the room timed out), the whole rest of that
    // participant's track showed "wasn't recorded" instead of "Camera off"
    // for the entire remainder of the class. If a LATER segment of the same
    // track kind exists (proving footage keeps going after this gap), this
    // is just a normal pause, not a permanent loss.
    const isGenuinelyLost = useCallback(
        (entry: any, trackKind: string, tracksField: string) => {
            if (!isRecordingLost(entry.id, trackKind)) return false;
            const atMs = (sessionStart || 0) + currentTime * 1000;
            const tracks: any[] = entry[tracksField] || [];
            return !tracks.some((t) => (t.startedAt || 0) > atMs);
        },
        [isRecordingLost, sessionStart, currentTime],
    );

    const isPresentAt = useCallback(
        (userId: string, atMs: number) => {
            const intervals = presenceIntervals.get(userId);
            if (!intervals) return false;
            return intervals.some((iv) => atMs >= iv.start && atMs <= iv.end);
        },
        [presenceIntervals],
    );

    // Admin-only addition: real total connected duration per participant, capped
    // to the replay window, computed from the same presenceIntervals the replay
    // player already derives from actual join/leave events - no invented numbers.
    const attendanceRows = useMemo(() => {
        if (!sessionStart) return [];
        const rangeEnd = sessionStart + totalDuration * 1000;
        return participants.map((p: any) => {
            const intervals = presenceIntervals.get(p.id) || [];
            let ms = 0;
            intervals.forEach((iv) => {
                const start = Math.max(iv.start, sessionStart);
                const end = Math.min(
                    iv.end === Infinity ? rangeEnd : iv.end,
                    rangeEnd,
                );
                if (end > start) ms += end - start;
            });
            return { id: p.id, name: p.name, role: p.role, durationMs: ms };
        });
    }, [participants, presenceIntervals, sessionStart, totalDuration]);

    const exportAttendanceCsv = useCallback(() => {
        if (typeof window === "undefined" || attendanceRows.length === 0) return;
        const header = "Name,Role,Duration (mm:ss)\n";
        const rows = attendanceRows.map((r) => {
            const safeName = `"${(r.name || "Unknown").replace(/"/g, '""')}"`;
            const m = Math.floor(r.durationMs / 60000);
            const s = Math.floor((r.durationMs % 60000) / 1000);
            const dur = `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
            return `${safeName},${r.role},${dur}`;
        });
        const csv = header + rows.join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `attendance-${classId}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, [attendanceRows, classId]);

    const visibleEntries = useMemo(() => {
        if (!sessionStart) return [];
        const results: any[] = [];
        const atMs = sessionStart + currentTime * 1000;

        const pickActive = (tracks: any[], userId?: string, trackKind?: string) => {
            if (!tracks || tracks.length === 0) return null;
            let best: any = null;
            for (const t of tracks) {
                if (!t?.startedAt) continue;
                if (!t.endedAt && userId && trackKind && isRecordingLost(userId, trackKind))
                    continue;
                const offset = (t.startedAt - sessionStart) / 1000;
                // Prefer the real egress-ended timestamp (webhook-reported, when the
                // track actually stopped recording) over the browser-measured media
                // duration - it's available immediately without waiting for
                // onLoadedMetadata and is accurate even if the media element hasn't
                // buffered enough to report its own duration yet. True for LiveKit
                // egress (ffmpeg writes the file in real time, so endedAt IS the last
                // frame). NOT true for client-mode: endedAt there is stamped once the
                // browser's upload finishes completing server-side - genuinely later
                // than the browser's own last captured frame. Confirmed live: a
                // segment's own <video> duration resolved to ~31.6s while its endedAt
                // implied a ~33.5s window, leaving this function treat an
                // already-exhausted element as still "active" for ~2 more seconds with
                // nothing left to play - a real, reproducible stuck-buffering/reload
                // loop, worst on a track's LAST segment since there's no next segment
                // to hand off to. Once the browser has actually measured the real
                // duration (only happens once the element is genuinely played/seeked
                // into - client-mode webm reports Infinity until then, see
                // handleLoadedMetadata), trust whichever bound is tighter.
                let end: number;
                if (t.endedAt) {
                    end = (t.endedAt - sessionStart) / 1000;
                    if (t.url && trackDurations[t.url]) {
                        end = Math.min(end, offset + trackDurations[t.url] / 1000);
                    }
                } else {
                    const dur = trackDurations[t.url]
                        ? trackDurations[t.url] / 1000
                        : Infinity;
                    end = offset + dur;
                }
                if (currentTime >= offset && currentTime <= end) {
                    if (!best || (t.startedAt || 0) > (best.startedAt || 0))
                        best = t;
                }
            }
            return best;
        };

        participants.forEach((p) => {
            const activeCam = pickActive(p.cameraTracks || [], p.id, "camera");
            const activeMic = pickActive(p.micTracks || [], p.id, "microphone");
            if (activeCam || activeMic)
                results.push({
                    ...p,
                    type: "CAMERA",
                    track: activeCam,
                    audioTrack: activeMic,
                    sortOrder: p.role === "TEACHER" ? 0 : 1,
                });
            else if (isPresentAt(p.id, atMs))
                results.push({
                    ...p,
                    type: "CAMERA",
                    track: null,
                    audioTrack: null,
                    sortOrder: p.role === "TEACHER" ? 0 : 1,
                });
            else {
                // Every track's own startedAt lands a few seconds after the
                // nominal sessionStart (device permission + publish setup
                // takes a moment after joining), and the WS "joined"
                // presence event isPresentAt relies on can lag even further
                // behind that (a separate socket from the LiveKit media
                // connection, observed 30+s behind in testing). Before
                // either has caught up, a participant who unambiguously WAS
                // in this class (they have at least one recorded track)
                // rendered as if nobody had ever joined at all --
                // "Waiting for participants to join..." on a fully
                // completed, fully-recorded class, every single time, until
                // playback was manually advanced past that gap. Show the
                // same placeholder tile the isPresentAt branch above uses.
                const allTracks = [
                    ...(p.cameraTracks || []),
                    ...(p.micTracks || []),
                    ...(p.screenTracks || []),
                    ...(p.screenAudioTracks || []),
                ];
                const earliestOffset = allTracks.length
                    ? Math.min(...allTracks.map((t) => (t.startedAt - sessionStart) / 1000))
                    : null;
                if (earliestOffset !== null && currentTime < earliestOffset)
                    results.push({
                        ...p,
                        type: "CAMERA",
                        track: null,
                        audioTrack: null,
                        sortOrder: p.role === "TEACHER" ? 0 : 1,
                    });
            }

            const activeScreen = pickActive(p.screenTracks || [], p.id, "screen");
            const activeScreenAudio = pickActive(p.screenAudioTracks || [], p.id, "screen_audio");
            if (activeScreen || activeScreenAudio)
                results.push({
                    ...p,
                    type: "SCREEN",
                    name: `${p.name}'s Screen`,
                    track: activeScreen,
                    audioTrack: activeScreenAudio,
                    sortOrder: 2,
                });
        });

        return results.sort((a, b) => a.sortOrder - b.sortOrder);
    }, [participants, sessionStart, currentTime, trackDurations, isPresentAt, isRecordingLost]);

    useEffect(() => {
        if (!isPlaying || isBuffering) return;
        const interval = setInterval(() => {
            setCurrentTime((prev) => {
                const next = prev + 0.1 * playbackSpeed;
                if (next >= totalDuration) {
                    setIsPlaying(false);
                    return totalDuration;
                }
                return next;
            });
        }, 100);
        return () => clearInterval(interval);
    }, [isPlaying, isBuffering, playbackSpeed, totalDuration]);

    const formatTime = (secs: number) => {
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60);
        return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    };

    // One consolidated fetch - the backend (/whiteboard/replay/:classId) already
    // assembles classInfo, participants, video tracks, all whiteboard events, all
    // chat messages (merged across every session for this class, ordered by real
    // timestamp), all presence events, and the computed sessionStart/totalDuration.
    // validateChatConnection (chat-webhook-service/src/ws-handler.ts) grants ADMIN
    // access to any class unconditionally, so no backend change was needed here.
    const loadReplayData = async (currentSession: any) => {
        try {
            const apiBase = getApiBaseUrl();
            const res = await fetch(`${apiBase}/whiteboard/replay/${classId}`, {
                headers: {
                    Authorization: `Bearer ${currentSession?.access_token}`,
                },
            });
            const data = await res.json();
            if (data.success) {
                setClassInfo(data.classInfo);
                setEnrolledParticipants(data.participants || []);
                setRecordings(data.videoRecordings || []);
                // Whiteboard history is no longer in this payload at all - see
                // ensureWhiteboardWindow below, invoked once sessionStart is known.
                setAllChatMessages(data.chatMessages || []);
                setAllPresenceEvents(data.presenceEvents || []);
                setAllPolls(data.polls || []);
                setSessionStart(data.sessionStart ?? null);
                setTotalDuration(data.totalDuration || 0);
                setLostRecordings(data.lostRecordings || []);
            } else {
                notifications.show({
                    title: "Couldn't load recording",
                    message: data.error || "Failed to fetch recording replay data.",
                    color: "red",
                });
            }
            setCurrentTime(0);
            lastTimeRef.current = null;
            setIsPlaying(false);
        } catch (err) {
            notifications.show({
                title: "Network error",
                message: "Failed to reach the recording service.",
                color: "red",
            });
        } finally {
            setLoading(false);
        }

        // Best-effort -- a fetch failure just leaves the generic "This part
        // wasn't recorded" label showing instead of the enriched reason.
        try {
            const apiBase = getApiBaseUrl();
            const res = await fetch(`${apiBase}/classroom/diagnostics/${classId}`, {
                headers: { Authorization: `Bearer ${currentSession?.access_token}` },
            });
            const data = await res.json();
            if (data.success) {
                const reasons = new Map<string, string>();
                for (const ev of data.events as any[]) {
                    const fallback = diagnosticEventReason(ev.eventType);
                    if (!fallback || !ev.participantIdentity) continue;
                    // The event's own message/metadata.reason is the actual
                    // specific cause the client reported (e.g. "Track gone
                    // during segment rotation") -- prefer it over the generic
                    // per-eventType guess, which can be flatly wrong for a
                    // cause other than the common one it was written for.
                    const specific = ev.metadata?.reason || ev.message;
                    const reason = specific ? `Not recorded - ${specific}.` : fallback;
                    const userId = ev.participantIdentity.replace(/-teacher$|-student$/i, "").toLowerCase();
                    const kind = trackKindFromDiagnosticMetadata(ev.metadata);
                    if (kind) reasons.set(`${userId}:${kind}`, reason);
                    else {
                        reasons.set(`${userId}:camera`, reason);
                        reasons.set(`${userId}:screen`, reason);
                    }
                }
                setDiagnosticReasons(reasons);
            }
        } catch (err) {
            // Non-fatal -- see comment above.
        }
    };

    // Human-readable, honest explanation for the diagnostic event types that
    // actually explain a missing/broken recording track -- "full
    // transparency" per explicit request, not just a bare "wasn't recorded".
    const diagnosticEventReason = (eventType: string): string | null => {
        switch (eventType) {
            case "CLIENT_RECORDING_JOB_ABANDONED":
                return "Not recorded - connection was too slow to keep up, and the upload queue built up faster than it could drain.";
            case "RECORDING_ERROR":
                return "Not recorded - the recorder hit an error and couldn't continue.";
            case "TRACK_SUBSCRIPTION_FAILED":
                return "Not recorded - this participant's track never connected.";
            case "WS_RELAY_CLOSED":
                return "Not recorded - lost connection to the classroom relay mid-session.";
            case "ROOM_DISCONNECTED":
                return "Not recorded - disconnected from the classroom before this segment.";
            default:
                return null;
        }
    };

    // client_diagnostics.metadata is an arbitrary per-eventType JSON blob;
    // CLIENT_RECORDING_JOB_ABANDONED/RECORDING_ERROR carry the track kind
    // that was actually affected so the reason can attach to the right tile
    // instead of blanketing every track this identity has.
    const trackKindFromDiagnosticMetadata = (metadata: any): string | null => {
        const raw = metadata?.trackType || metadata?.trackKind || metadata?.kind;
        if (!raw) return null;
        const lower = String(raw).toLowerCase();
        if (lower.includes("screen")) return "screen";
        if (lower.includes("camera") || lower.includes("video")) return "camera";
        if (lower.includes("mic") || lower.includes("audio")) return "microphone";
        return null;
    };

    // Fetches the [fromMs,toMs) whiteboard window covering `targetMs` (absolute
    // epoch ms) if it isn't already loaded, merging results into
    // allWhiteboardEvents (deduped by id). Also prefetches the NEXT window
    // ahead of `targetMs` during normal forward playback, same as a video
    // player buffering the next segment before it's needed - the reasoning
    // for why this exists at all lives on getWhiteboardReplayWindow
    // (chat-webhook-service/src/classroom-controllers.ts).
    const ensureWhiteboardWindow = useCallback(
        async (targetMs: number, authSession: any) => {
            const windowStart = Math.floor(targetMs / WHITEBOARD_WINDOW_MS) * WHITEBOARD_WINDOW_MS;
            const isCovered = (from: number) =>
                loadedRangesRef.current.some((r) => from >= r.from && from < r.to);

            const windowsToFetch = [windowStart, windowStart + WHITEBOARD_WINDOW_MS].filter(
                (from) => !isCovered(from) && !pendingWindowFetchRef.current.has(String(from)),
            );
            if (windowsToFetch.length === 0) return;

            for (const from of windowsToFetch) pendingWindowFetchRef.current.add(String(from));
            const bufferKey = `whiteboard:${windowStart}`;
            handleLoadingChange(bufferKey, true);
            try {
                const apiBase = getApiBaseUrl();
                const results = await Promise.all(
                    windowsToFetch.map(async (from) => {
                        const to = from + WHITEBOARD_WINDOW_MS;
                        const res = await fetch(
                            `${apiBase}/whiteboard/replay/${classId}/window?fromMs=${from}&toMs=${to}`,
                            { headers: { Authorization: `Bearer ${authSession?.access_token}` } },
                        );
                        const json = await res.json();
                        return { from, to, events: json.success ? (json.events || []) : [] };
                    }),
                );
                setAllWhiteboardEvents((prev) => {
                    const byId = new Map(prev.map((e) => [e.id, e]));
                    for (const r of results) for (const e of r.events) byId.set(e.id, e);
                    return Array.from(byId.values());
                });
                loadedRangesRef.current = [
                    ...loadedRangesRef.current,
                    ...results.map((r) => ({ from: r.from, to: r.to })),
                ];
            } finally {
                for (const from of windowsToFetch) pendingWindowFetchRef.current.delete(String(from));
                handleLoadingChange(bufferKey, false);
            }
        },
        [classId, handleLoadingChange],
    );

    useEffect(() => {
        const init = async () => {
            const {
                data: { session: currentSession },
            } = await supabase.getSession();
            if (!currentSession) {
                window.location.href =
                    getLoginUrl() + "?return_to=/admin&role=ADMIN";
                return;
            }
            setSession(currentSession);
            await loadReplayData(currentSession);
        };
        init();

        const {
            data: { subscription },
        } = supabase.onAuthStateChange((_event, currentSession) =>
            setSession(currentSession),
        );
        return () => subscription.unsubscribe();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [classId]);

    // Separate from the scene-rendering effect below (which needs excalidrawAPI
    // mounted first) - this fires on every currentTime/sessionStart change
    // regardless, so the window for wherever the user has scrubbed to (or is
    // about to reach during normal playback) is always being fetched/prefetched
    // even before the Excalidraw canvas itself has mounted.
    useEffect(() => {
        if (!sessionStart) return;
        void ensureWhiteboardWindow(sessionStart + currentTime * 1000, session);
    }, [sessionStart, currentTime, session, ensureWhiteboardWindow]);

    // Turns a `{ s3Path }`-only whiteboard file reference (see
    // TeacherClassroom.tsx's uploadAndRelayFiles) back into a real dataURL
    // Excalidraw can render. Pasted-image replay never worked at all before
    // this - same fix already applied to host's recordings page and to
    // StudentClassroom's live view; this page was one of the remaining gaps.
    // Caches signed results by s3Path so repeat calls during normal playback
    // and after a scrub's resetScene (which drops Excalidraw's own in-memory
    // file store) don't re-fetch/re-sign.
    const hydratedDataUrlCacheRef = useRef<Map<string, string>>(new Map());
    const hydrateAndAddFiles = useCallback(async (rawFiles: any[]) => {
        if (!excalidrawAPI || rawFiles.length === 0) return;
        const toAdd: any[] = [];
        const needsSigning: any[] = [];
        for (const f of rawFiles) {
            if (f.dataURL) { toAdd.push(f); continue; }
            if (!f.s3Path) continue;
            const cached = hydratedDataUrlCacheRef.current.get(f.s3Path);
            if (cached) toAdd.push({ id: f.id, mimeType: f.mimeType, created: f.created, dataURL: cached });
            else needsSigning.push(f);
        }
        if (toAdd.length > 0) excalidrawAPI.addFiles(toAdd);
        if (needsSigning.length === 0) return;
        // No placeholder file added -- Excalidraw only ever decodes a given
        // fileId once (App.updateImageCache skips any element whose fileId is
        // already in imageCache), so adding a same-id placeholder first and
        // then the real bytes under that same id never actually swapped in --
        // the placeholder silently won forever. Leave the element file-less
        // until the real dataURL is ready below; Excalidraw's own default
        // broken-image state covers the gap.
        try {
            const apiBase = getApiBaseUrl();
            const res = await fetch(`${apiBase}/whiteboard/${classId}/image-sign`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session?.access_token}`,
                },
                body: JSON.stringify({ paths: needsSigning.map((f) => f.s3Path) }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || "sign failed");
            const hydrated = await Promise.all(
                needsSigning.map(async (f) => {
                    const signedUrl = data.urls[f.s3Path];
                    const blob = await (await fetch(signedUrl)).blob();
                    const dataURL: string = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result as string);
                        reader.onerror = reject;
                        reader.readAsDataURL(blob);
                    });
                    hydratedDataUrlCacheRef.current.set(f.s3Path, dataURL);
                    return { id: f.id, mimeType: f.mimeType, created: f.created, dataURL };
                }),
            );
            excalidrawAPI.addFiles(hydrated);
        } catch (err) {
            console.warn("[Whiteboard replay] failed to hydrate S3-backed image(s):", err);
        }
    }, [excalidrawAPI, classId, session]);

    useEffect(() => {
        if (!excalidrawAPI || !sessionStart) return;
        // Already all sessions for this class, merged and ordered by real timestamp
        // by the backend - no per-session filtering here, so a rejoin/retry doesn't
        // hide earlier whiteboard activity. Only covers whatever windows have been
        // fetched so far (ensureWhiteboardWindow above) - a scrub into a
        // not-yet-loaded span shows the last-known state until its window lands,
        // same buffering-lock UX as a not-yet-buffered video segment.
        const sessionWbEvents = allWhiteboardEvents;
        const timeDiff = lastTimeRef.current === null ? Infinity : currentTime - lastTimeRef.current;
        // The very first whiteboard window landing (ensureWhiteboardWindow's
        // fetch completing) needs to force a full rebuild even if currentTime
        // hasn't moved since - otherwise, if that fetch resolves while still
        // at t=0 (the common case, right after initial page load), the
        // "only apply what's new since last time" incremental-merge path
        // below never gets a chance to seed the map from the real keyframe
        // at all: this effect's OWN earlier run (before the fetch resolved,
        // pool empty) already advanced lastTimeRef past t=0 while applying
        // nothing. Confirmed live: without this, content drawn right at the
        // very start of a class stayed invisible until some LATER, unrelated
        // seek happened to trigger a real scrub-rebuild - reading as strokes
        // "popping in" fully-formed well after they were actually drawn,
        // instead of showing up progressively from the start.
        //
        // Scoped to "never successfully seeded yet" rather than "any time new
        // data arrives" on purpose - the latter would also fire every time
        // Phase 1's windowing prefetches the NEXT window during otherwise-
        // smooth continuous playback, forcing an excalidrawAPI.resetScene()
        // (visible flicker) for no reason once the scene is already correct.
        const dataGrew = sessionWbEvents.length !== lastEventCountRef.current;
        lastEventCountRef.current = sessionWbEvents.length;
        const isScrub = timeDiff < 0 || timeDiff > 1.5 || (dataGrew && !sceneSeededRef.current);
        lastTimeRef.current = currentTime;

        const applicableEvents = sessionWbEvents.filter((evt) => {
            const relativeOffset = (evt.timestamp - sessionStart) / 1000;
            return isScrub
                ? relativeOffset <= currentTime
                : relativeOffset > currentTime - timeDiff &&
                      relativeOffset <= currentTime;
        });

        if (applicableEvents.length === 0 && !isScrub) return;

        const searchPool = isScrub
            ? sessionWbEvents.filter(
                  (evt) => (evt.timestamp - sessionStart) / 1000 <= currentTime,
              )
            : applicableEvents;

        if (isScrub && typeof excalidrawAPI.resetScene === "function") {
            excalidrawAPI.resetScene();
        }

        // A scrub rebuilds the whole map from scratch (searchPool = everything
        // up to currentTime); continuous playback only merges the small new
        // slice (searchPool = applicableEvents) onto whatever's already there.
        // Either way: an EXCALIDRAW_SYNC replaces the map wholesale (full-scene
        // keyframe), an EXCALIDRAW_DIFF merges its elements in by id. A stray
        // DIFF with no keyframe ever seen (shouldn't happen once the backend's
        // keyframe-anchored windowing is working, but not fatal if it does)
        // just merges onto whatever partial state exists.
        if (isScrub) sceneElementsMapRef.current = new Map();
        if (searchPool.length > 0) sceneSeededRef.current = true;
        let latestViewport: { scrollX: number; scrollY: number; zoom: number } | null = null;
        let latestToggle: boolean | null = null;
        const filesToHydrate: any[] = [];
        for (const evt of searchPool) {
            try {
                const payload = JSON.parse(evt.payloadJsonb);
                if (payload.type === "EXCALIDRAW_SYNC") {
                    sceneElementsMapRef.current = new Map(
                        payload.elements.map((el: any) => [el.id, el]),
                    );
                } else if (payload.type === "EXCALIDRAW_DIFF") {
                    for (const el of payload.elements) sceneElementsMapRef.current.set(el.id, el);
                } else if (payload.type === "TOGGLE_BOARD") {
                    latestToggle = payload.enabled;
                    continue;
                } else {
                    continue;
                }
                if (payload.viewport) latestViewport = payload.viewport;
                if (payload.files && payload.files.length > 0) filesToHydrate.push(...payload.files);
            } catch (e) {}
        }
        if (filesToHydrate.length > 0) void hydrateAndAddFiles(filesToHydrate);

        // TeacherClassroom.tsx captures the live scrollX/scrollY/zoom with every
        // sync/diff - without restoring it here, elements render at wherever
        // Excalidraw's default camera sits (0,0 zoom 1), so drawn content can
        // silently land off-screen until the viewer manually zooms out to find it.
        const appState = latestViewport
            ? {
                  scrollX: latestViewport.scrollX,
                  scrollY: latestViewport.scrollY,
                  zoom: { value: latestViewport.zoom },
                  theme: colorScheme as any,
                  gridModeEnabled: true,
              }
            : {
                  theme: colorScheme as any,
                  gridModeEnabled: true,
              };
        excalidrawAPI.updateScene({
            elements: Array.from(sceneElementsMapRef.current.values()),
            ...(appState ? { appState } : {}),
        });

        if (latestToggle !== null) setBoardEnabled(latestToggle);
    }, [
        currentTime,
        excalidrawAPI,
        allWhiteboardEvents,
        sessionStart,
        hydrateAndAddFiles,
    ]);

    useEffect(() => {
        // Braces are load-bearing here, not style: without them this is a
        // single-expression arrow function whose IMPLICIT RETURN VALUE becomes
        // the effect's cleanup function. scrollIntoView() returns undefined on
        // a standard DOM Element, but if it's called on something else (or a
        // polyfill/extension returns non-undefined), React tries to invoke
        // that return value as a cleanup function and crashes with
        // "TypeError: i is not a function" - see host's identical page for the
        // production crash report this guards against.
        chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [currentTime]);

    const handleLoadedMetadata = (
        e: React.SyntheticEvent<HTMLMediaElement>,
        trackUrl: string,
        trackStartAt: number,
        isHiddenPreloader: boolean = false,
    ) => {
        if (e.currentTarget) {
            const mediaDurationSecs = e.currentTarget.duration;
            const mediaDurationMs = mediaDurationSecs * 1000;
            // Client-side (MediaRecorder-origin) webm files report duration as
            // Infinity on initial load - the format doesn't write a duration
            // into the container header the way LiveKit egress's ffmpeg-produced
            // files do; the browser only resolves the real duration once the
            // file is seeked. Previously this just bailed here, which meant
            // trackDurations NEVER got populated for client-mode segments via
            // any path - not the hidden metadata-only preloader (nothing ever
            // forces it to seek), not the active/synced element either (by
            // the time natural playback would resolve it, pickActive had
            // already kept the segment "active" past its real end and gone
            // into the stuck seek-past-end/waiting retry loop this was
            // supposed to prevent - confirmed live, worst on a track's LAST
            // segment). Force it: seeking to a huge offset makes Chrome
            // clamp and resolve the container's real duration immediately,
            // which fires 'durationchange' again with a finite value. Done
            // on the hidden muted preloader wherever possible (zero visible
            // side effect) so the real duration is known BEFORE a segment
            // can ever become active.
            if (!Number.isFinite(mediaDurationMs)) {
                // Never force-seek a VISIBLE element to resolve duration - that
                // shows a real black frame while the huge seek's byte-range
                // request round-trips, and CloudFront's origin-fetch latency
                // (vs. direct S3's near-instant response) turned what used to
                // be an imperceptible flash into a multi-second black screen on
                // every pinned/grid track. The hidden near-playhead preloader
                // below mounts for this exact URL and resolves+saves its
                // duration on its own invisible element; a visible element just
                // keeps playing normally while that happens, unaffected.
                if (!isHiddenPreloader) return;
                const el = e.currentTarget;
                if (!durationResolveAttemptedRef.current.has(trackUrl)) {
                    durationResolveAttemptedRef.current.add(trackUrl);
                    const onResolved = () => {
                        el.removeEventListener("durationchange", onResolved);
                        if (Number.isFinite(el.duration)) {
                            handleLoadedMetadata({ currentTarget: el } as any, trackUrl, trackStartAt, true);
                        }
                        // Harmless here - this element is hidden, never seen.
                        el.currentTime = 0;
                    };
                    el.addEventListener("durationchange", onResolved);
                    el.currentTime = 1e10;
                }
                return;
            }

            // Save duration to local state for timeline visibility
            setTrackDurations((prev) => ({
                ...prev,
                [trackUrl]: mediaDurationMs,
            }));

            // Update total global duration if this track ends later than the current max
            if (sessionStart) {
                const trackEndOffset =
                    (trackStartAt - sessionStart + mediaDurationMs) / 1000;
                setTotalDuration((prev) => Math.max(prev, trackEndOffset));
            }
        }
    };

    const pinnedEntry = useMemo(
        () =>
            visibleEntries.find((v) => `${v.id}-${v.type}` === pinnedIdentity),
        [visibleEntries, pinnedIdentity],
    );
    const pinnedUrl = pinnedEntry?.track?.url;

    useEffect(() => {
        pinnedVideoStartedAtRef.current = pinnedEntry?.track?.startedAt ?? null;
    }, [pinnedEntry]);

    // See host's identical comment - screenshare-mode classes never had a
    // live-synced whiteboard, so default to the teacher's recorded screen
    // instead of a blank Excalidraw canvas.
    const isScreenshareWhiteboard = classInfo?.whiteboardMode === "screenshare";
    const teacherParticipant = participants.find((p: any) => p.role === "TEACHER");
    const teacherHasAnyScreenRecording = (teacherParticipant?.screenTracks?.length ?? 0) > 0;
    const autoPinAppliedRef = useRef(false);
    useEffect(() => {
        if (autoPinAppliedRef.current) return;
        if (!isScreenshareWhiteboard || !teacherParticipant || !teacherHasAnyScreenRecording) return;
        autoPinAppliedRef.current = true;
        setPinnedIdentity(`${teacherParticipant.id}-SCREEN`);
    }, [isScreenshareWhiteboard, teacherParticipant, teacherHasAnyScreenRecording]);

    const handleLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    let MainPaneContent = null;
    if (pinnedIdentity && pinnedEntry) {
        const isTeacher = pinnedEntry.role === "TEACHER";
        const rawName = pinnedEntry.name.split("-")[0];
        const prettyName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        const displayName =
            pinnedEntry.type === "CAMERA"
                ? isTeacher
                    ? `${prettyName} (Host)`
                    : prettyName
                : `${prettyName}'s Screen`;

        MainPaneContent = (
            <div className="flex-grow relative bg-slate-950 overflow-hidden">
                {pinnedUrl ? (
                    <VideoWithLoader
                        key={pinnedUrl}
                        innerRef={(el) => {
                            (videoRef as any).current = el;
                        }}
                        src={pinnedUrl}
                        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                        onLoadingChange={handleLoadingChange}
                        onDurationChange={(e) =>
                            handleLoadedMetadata(e, pinnedUrl, pinnedEntry!.track.startedAt)
                        }
                    />
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950 text-slate-400 text-center">
                        <Presentation
                            size={48}
                            className="mx-auto mb-4 opacity-50"
                        />
                        <p>No track available</p>
                    </div>
                )}
                {pinnedEntry?.audioTrack ? (
                    <AudioWithLoader
                        key={pinnedEntry.audioTrack.url}
                        innerRef={(el) => {
                            if (el)
                                participantVideoRefs.current.set(
                                    `${pinnedEntry.id}-${pinnedEntry.type}-pinned-audio`,
                                    {
                                        element: el,
                                        trackStartedAt:
                                            pinnedEntry.audioTrack.startedAt,
                                    },
                                );
                            else
                                participantVideoRefs.current.delete(
                                    `${pinnedEntry.id}-${pinnedEntry.type}-pinned-audio`,
                                );
                        }}
                        src={pinnedEntry.audioTrack.url}
                        onLoadingChange={handleLoadingChange}
                        onDurationChange={(e) =>
                            handleLoadedMetadata(e, pinnedEntry.audioTrack.url, pinnedEntry.audioTrack.startedAt)
                        }
                    />
                ) : null}
                <div className="absolute top-3 left-3 bg-sky-500/90 text-white text-xs font-bold px-2.5 py-1 rounded-full z-20">
                    {displayName}
                </div>
                <button
                    onClick={() => setPinnedIdentity(null)}
                    className="absolute top-3 right-3 bg-black/60 text-white text-xs font-semibold px-2.5 py-1 rounded-full z-20"
                >
                    Unpin
                </button>
            </div>
        );
    } else if (isScreenshareWhiteboard) {
        MainPaneContent = (
            <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                <div className="text-center">
                    <Monitor size={48} className="mx-auto mb-4 opacity-50" />
                    <p>
                        {teacherHasAnyScreenRecording
                            ? "Teacher's screen wasn't shared at this point"
                            : "No screen recording available for this class"}
                    </p>
                </div>
            </div>
        );
    } else {
        MainPaneContent = (
            <div
                className="flex-grow relative z-0"
                style={{ height: "100%", width: "100%" }}
            >
                <Excalidraw
                    excalidrawAPI={(api) => setExcalidrawAPI(api)}
                    // Uncontrolled on purpose - see TeacherClassroom.tsx's
                    // identical comment. A controlled `theme` prop stomped the
                    // viewer's own light/dark pick back on every re-render.
                    initialData={{ appState: { theme: colorScheme as any, gridModeEnabled: true } }}
                    viewModeEnabled={true}
                    zenModeEnabled={true}
                />
                {isBuffering && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/10 dark:bg-black/30 pointer-events-none z-10">
                        <Loader2 size={26} className="animate-spin text-sky-600" />
                    </div>
                )}
            </div>
        );
    }

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0B1121] gap-4">
                <Loader2 className="animate-spin text-sky-600" size={44} />
                <p className="text-slate-500 dark:text-slate-400 font-medium">
                    Loading recording...
                </p>
            </div>
        );
    }

    if (!sessionStart) {
        return (
            <>
                <Navbar session={session} onLogout={handleLogout} />
                <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#0B1121] pt-16 px-4">
                    <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm text-center border border-slate-200 dark:border-slate-800 max-w-md w-full">
                        <MonitorPlay
                            size={40}
                            className="mx-auto mb-4 text-slate-300 dark:text-slate-700"
                        />
                        <h1 className="text-xl font-bold mb-2">
                            No Recording Available
                        </h1>
                        <p className="text-slate-500 dark:text-slate-400 mb-6 text-sm">
                            This class has no video, whiteboard, or chat
                            history to replay - it may not have actually been
                            held yet.
                        </p>
                        <button
                            onClick={() => router.push("/recordings")}
                            className="w-full bg-sky-600 hover:bg-sky-700 text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2"
                        >
                            <ArrowLeft size={18} /> Back to Recordings
                        </button>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
            <div className="max-lg:landscape:hidden">
                <Navbar session={session} onLogout={handleLogout} />
            </div>
            <style>{`
                @media (max-width: 1023px) {
                    .App-toolbar { display: none !important; }
                }
            `}</style>
            <div className="flex flex-col landscape:flex-row lg:flex-row h-screen bg-slate-50 dark:bg-[#0B1121] pt-16 max-lg:landscape:pt-0 max-lg:portrait:overflow-y-auto landscape:overflow-hidden lg:overflow-hidden text-slate-900 dark:text-slate-100">
                {/* Hidden pre-loader for duration gathering - ONLY for segments
                    near the current playhead (or coming up soon), not every
                    segment of every participant for the whole class. A class
                    with many participants/segment-restarts (one crash class
                    had 82 class_recordings rows) used to mount a preload
                    element for all 82 on page load regardless of whether
                    they'd ever be watched; this mirrors the same
                    current-position-plus-lookahead buffering used for
                    whiteboard windowing and, going forward, video decode. */}
                <div className="hidden">
                    {participants.map((p) => {
                        const playheadMs = sessionStart != null ? sessionStart + currentTime * 1000 : null;
                        const isNearPlayhead = (startedAt: number) => {
                            if (playheadMs === null) return false;
                            const PRELOAD_LOOKBACK_MS = 15_000;
                            const PRELOAD_LOOKAHEAD_MS = 60_000;
                            return startedAt >= playheadMs - PRELOAD_LOOKBACK_MS && startedAt <= playheadMs + PRELOAD_LOOKAHEAD_MS;
                        };
                        const nearCam = (p.cameraTracks || []).filter((t: any) => isNearPlayhead(t.startedAt));
                        const nearScreen = (p.screenTracks || []).filter((t: any) => isNearPlayhead(t.startedAt));
                        const nearMic = (p.micTracks || []).filter((t: any) => isNearPlayhead(t.startedAt));
                        const nearScreenAudio = (p.screenAudioTracks || []).filter((t: any) => isNearPlayhead(t.startedAt));
                        return (
                        <React.Fragment key={`preload-${p.id}`}>
                            {nearCam.map((t: any) => (
                                <video
                                    key={t.url}
                                    src={t.url}
                                    preload="metadata"
                                    muted
                                    onLoadedMetadata={(e) =>
                                        handleLoadedMetadata(
                                            e,
                                            t.url,
                                            t.startedAt,
                                            true,
                                        )
                                    }
                                />
                            ))}
                            {nearScreen.map((t: any) => (
                                <video
                                    key={t.url}
                                    src={t.url}
                                    preload="metadata"
                                    muted
                                    onLoadedMetadata={(e) =>
                                        handleLoadedMetadata(
                                            e,
                                            t.url,
                                            t.startedAt,
                                            true,
                                        )
                                    }
                                />
                            ))}
                            {nearMic.map((t: any) => (
                                <audio
                                    key={t.url}
                                    src={t.url}
                                    preload="metadata"
                                    muted
                                    onLoadedMetadata={(e) =>
                                        handleLoadedMetadata(
                                            e,
                                            t.url,
                                            t.startedAt,
                                            true,
                                        )
                                    }
                                />
                            ))}
                            {nearScreenAudio.map((t: any) => (
                                <audio
                                    key={t.url}
                                    src={t.url}
                                    preload="metadata"
                                    muted
                                    onLoadedMetadata={(e) =>
                                        handleLoadedMetadata(
                                            e,
                                            t.url,
                                            t.startedAt,
                                            true,
                                        )
                                    }
                                />
                            ))}
                        </React.Fragment>
                        );
                    })}
                </div>

                <div className="shrink-0 landscape:shrink landscape:flex-grow lg:shrink lg:flex-grow p-2 sm:p-4 lg:p-6 flex flex-col gap-2 sm:gap-4 relative min-w-0 min-h-0">
                    <div className="max-lg:portrait:flex-none max-lg:portrait:h-[64vh] bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex-grow relative overflow-hidden flex flex-col">
                        <div className="max-lg:landscape:hidden p-2.5 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-start gap-2 flex-wrap bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                        onClick={() => router.push("/recordings")}
                                        className="p-1 -ml-1 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors shrink-0"
                                        title="Back to Recordings"
                                    >
                                        <ArrowLeft size={16} />
                                    </button>
                                    <MonitorPlay
                                        size={16}
                                        className="text-sky-500 shrink-0"
                                    />
                                    <h2 className="font-bold text-sm md:text-base truncate">
                                        {classInfo?.title || "Recording"}
                                    </h2>
                                    <span className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5 text-white" style={{ backgroundColor: "#228be6" }}>
                                        Timestamped Tracks
                                    </span>
                                    <span className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5" style={{ backgroundColor: colors.primary, color: "#FFFFFF" }}>
                                        Admin · Oversight
                                    </span>
                                </div>
                                {classInfo && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                        {classInfo.scheduledFor &&
                                            new Date(classInfo.scheduledFor).toLocaleDateString("en-US", {
                                                month: "short",
                                                day: "numeric",
                                                year: "numeric",
                                            })}
                                        {" · "}
                                        {formatTime(totalDuration)} duration
                                        {classInfo.recordingStartedAt && classInfo.endedAt && (
                                            <>
                                                {" · "}
                                                {new Date(classInfo.recordingStartedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                {" - "}
                                                {new Date(classInfo.endedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                            </>
                                        )}
                                        {classInfo.teacherName && ` · ${classInfo.teacherName}`}
                                    </p>
                                )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <Button
                                    variant="outline"
                                    size="xs"
                                    leftSection={<Share1 size={13} />}
                                    onClick={() => {
                                        if (typeof window !== "undefined") {
                                            navigator.clipboard.writeText(window.location.href);
                                            notifications.show({
                                                title: "Link copied",
                                                message: "Recording link copied to clipboard.",
                                                color: "teal",
                                            });
                                        }
                                    }}
                                >
                                    Share
                                </Button>
                                <button
                                    onClick={() => setIsFullscreen((f) => !f)}
                                    className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                                >
                                    {isFullscreen ? (
                                        <Minimize2 size={13} />
                                    ) : (
                                        <Maximize2 size={13} />
                                    )}
                                </button>
                            </div>
                        </div>
                        <div
                            className={
                                isFullscreen
                                    ? "fixed inset-0 z-[100] bg-black flex flex-col p-4"
                                    : "flex-grow flex flex-col min-h-0"
                            }
                        >
                            <div className="flex-grow relative min-h-0 flex flex-col">
                                {MainPaneContent}
                                {isFullscreen && (
                                    <button
                                        onClick={() => setIsFullscreen(false)}
                                        className="absolute top-4 right-4 z-[9999] bg-black/60 hover:bg-black/80 text-white rounded-full p-2 transition-all"
                                    >
                                        <Minimize2 size={18} />
                                    </button>
                                )}
                            </div>

                            <div
                                className={`w-full flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 sm:py-2.5 ${isFullscreen ? "bg-slate-900 border-t border-slate-800 text-white" : "bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800"}`}
                            >
                                <button
                                    onClick={() => {
                                        const willPlay = !isPlaying;
                                        setIsPlaying(willPlay);
                                    }}
                                    disabled={isBuffering}
                                    title={isBuffering ? "Buffering…" : undefined}
                                    className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-sky-600 hover:bg-sky-700 disabled:opacity-60 disabled:cursor-wait text-white transition-all active:scale-95 shadow-sm flex-shrink-0"
                                >
                                    {isBuffering ? (
                                        <Loader2 size={16} className="animate-spin" />
                                    ) : isPlaying ? (
                                        <svg
                                            className="w-3.5 h-3.5 fill-current"
                                            viewBox="0 0 24 24"
                                        >
                                            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                                        </svg>
                                    ) : (
                                        <svg
                                            className="w-3.5 h-3.5 fill-current ml-0.5"
                                            viewBox="0 0 24 24"
                                        >
                                            <path d="M8 5v14l11-7z" />
                                        </svg>
                                    )}
                                </button>

                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 min-w-[75px] text-center select-none flex-shrink-0">
                                    {isBuffering ? "Buffering…" : `${formatTime(currentTime)} / ${formatTime(totalDuration)}`}
                                </span>

                                <div className="relative flex-grow">
                                    {hoverTime !== null && !isBuffering && (
                                        <span
                                            className="pointer-events-none absolute bottom-full mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white z-50"
                                            style={{ left: `${hoverFrac * 100}%` }}
                                        >
                                            {formatTime(hoverTime)}
                                        </span>
                                    )}
                                    <input
                                        type="range"
                                        min={0}
                                        max={totalDuration}
                                        step={0.1}
                                        value={currentTime}
                                        disabled={isBuffering}
                                        onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            setCurrentTime(val);
                                        }}
                                        onMouseMove={(e) => {
                                            const rect = e.currentTarget.getBoundingClientRect();
                                            const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                                            setHoverFrac(frac);
                                            setHoverTime(frac * totalDuration);
                                        }}
                                        onMouseLeave={() => setHoverTime(null)}
                                        className="w-full accent-sky-500 h-1 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer disabled:cursor-wait disabled:opacity-60 outline-none focus:outline-none focus-visible:outline-none [&::-webkit-slider-thumb]:shadow-none [&::-moz-range-thumb]:shadow-none"
                                    />
                                </div>

                                <div className="flex items-center bg-slate-200/60 dark:bg-slate-800 p-0.5 rounded-xl flex-shrink-0">
                                    {[1, 1.5, 2].map((speed) => (
                                        <button
                                            key={speed}
                                            onClick={() => {
                                                setPlaybackSpeed(speed);
                                            }}
                                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${playbackSpeed === speed ? "bg-white dark:bg-slate-700 text-sky-600 shadow-sm" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
                                        >
                                            {speed}x
                                        </button>
                                    ))}
                                </div>

                            </div>
                        </div>
                    </div>
                </div>
                {isMaximized && (
                    <button
                        onClick={() => setIsMaximized(false)}
                        title="Show details panel"
                        className="hidden landscape:flex lg:flex items-center justify-center h-9 w-6 rounded-l-lg bg-white dark:bg-slate-900 border border-r-0 border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 shadow-sm shrink-0 self-center -mr-2 z-10"
                    >
                        <IconLayoutSidebarRightExpand size={14} />
                    </button>
                )}
                <div
                    style={{ ["--sidebar-w" as any]: `${sidebarWidth}px` }}
                    className={`relative shrink-0 flex flex-col p-2 sm:p-4 lg:p-6 landscape:pl-0 lg:pl-0 w-full landscape:w-[var(--sidebar-w)] lg:w-[var(--sidebar-w)] min-h-0 ${isMaximized ? "landscape:hidden lg:hidden" : "landscape:flex lg:flex"}`}
                >
                    <div
                        onPointerDown={handleSidebarResizeStart}
                        className="hidden landscape:block lg:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 hover:bg-sky-300/50 dark:hover:bg-sky-600/40 rounded-full transition-colors"
                        title="Drag to resize"
                    />
                    <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden min-h-0">
                        <div className="flex border-b border-slate-200 dark:border-slate-800 px-2 pt-2 bg-slate-50/50 dark:bg-slate-900/50">
                            <button
                                onClick={() => setActiveTab("details")}
                                className={`flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 ${activeTab === "details" ? "border-sky-500 text-sky-600" : "border-transparent text-slate-500"}`}
                            >
                                <FileTextMultiple size={15} /> <span className="max-lg:landscape:hidden">Details</span>
                            </button>
                            <button
                                onClick={() => setActiveTab("people")}
                                className={`flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 ${activeTab === "people" ? "border-sky-500 text-sky-600" : "border-transparent text-slate-500"}`}
                            >
                                <Users size={15} /> <span className="max-lg:landscape:hidden">People</span>
                            </button>
                            <button
                                onClick={() => setActiveTab("chat")}
                                className={`flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 ${activeTab === "chat" ? "border-sky-500 text-sky-600" : "border-transparent text-slate-500"}`}
                            >
                                <MessageSquare size={15} /> <span className="max-lg:landscape:hidden">Chat</span>
                            </button>
                            {allPolls.length > 0 && (
                                <button
                                    onClick={() => setActiveTab("polls")}
                                    className={`flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 ${activeTab === "polls" ? "border-sky-500 text-sky-600" : "border-transparent text-slate-500"}`}
                                >
                                    <BarChart2 size={15} /> <span className="max-lg:landscape:hidden">Polls</span>
                                </button>
                            )}
                            <button
                                onClick={() => setIsMaximized(true)}
                                title="Minimize panel - more room for the player"
                                className="hidden landscape:flex lg:flex items-center justify-center h-7 w-7 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 transition-colors shrink-0 ml-auto mt-1 mr-1"
                            >
                                <IconLayoutSidebarRightCollapse size={16} />
                            </button>
                        </div>

                        <div
                            className={`flex-1 min-h-0 bg-slate-50 dark:bg-[#0F172A] p-4 overflow-y-auto ${activeTab === "polls" ? "block" : "hidden"}`}
                        >
                            {visiblePoll ? (
                                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3">
                                    <div className="flex items-center gap-2">
                                        <CertificateBadge1 size={18} className="text-amber-500" />
                                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                                            {visiblePoll.questionText}
                                        </p>
                                    </div>
                                    {visiblePoll.top10.length === 0 ? (
                                        <p className="text-xs text-slate-400">
                                            No submissions yet at this point in the class.
                                        </p>
                                    ) : (
                                        <div className="flex flex-col gap-1.5">
                                            {visiblePoll.top10.map((entry) => (
                                                <div
                                                    key={entry.studentId}
                                                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                                                >
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="text-xs font-bold text-slate-400 w-5">
                                                            #{entry.rank}
                                                        </span>
                                                        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                            {entry.name}
                                                        </span>
                                                    </div>
                                                    <span className="text-xs text-slate-400 font-medium">
                                                        {(entry.timeTakenMs / 1000).toFixed(2)}s
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    <p className="text-[11px] text-slate-400">
                                        {visiblePoll.totalSubmissions} submission
                                        {visiblePoll.totalSubmissions === 1 ? "" : "s"}
                                    </p>
                                </div>
                            ) : (
                                <p className="text-center text-slate-400 text-sm mt-8">
                                    No poll running at this point in the class.
                                </p>
                            )}
                        </div>

                        {/* Admin-only addition: Session Details / Attendance panel. Real
                            data only - teacher/date/duration come straight from classInfo,
                            attendance durations are derived from presenceIntervals above
                            (actual join/leave events), nothing here is fabricated. */}
                        <div
                            className={`flex-1 min-h-0 bg-slate-50 dark:bg-[#0F172A] p-4 overflow-y-auto ${activeTab === "details" ? "flex flex-col gap-4" : "hidden"}`}
                        >
                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                                <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-3">
                                    Session Details
                                </h3>
                                <dl className="flex flex-col gap-2.5 text-xs">
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0">
                                            <User2 size={13} /> Teacher
                                        </dt>
                                        <dd className="font-semibold text-right truncate">
                                            {classInfo?.teacherName || "-"}
                                        </dd>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0">
                                            <IconChalkboard size={13} /> Class / Batch
                                        </dt>
                                        <dd
                                            className="font-semibold text-right truncate max-w-[60%]"
                                            title={classInfo?.title}
                                        >
                                            {classInfo?.title || "-"}
                                        </dd>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0">
                                            <CalendarTime size={13} /> Date
                                        </dt>
                                        <dd className="font-semibold text-right">
                                            {classInfo?.scheduledFor
                                                ? new Date(classInfo.scheduledFor).toLocaleDateString("en-US", {
                                                      month: "short",
                                                      day: "numeric",
                                                      year: "numeric",
                                                  })
                                                : "-"}
                                        </dd>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0">
                                            <ClockThree size={13} /> Duration
                                        </dt>
                                        <dd className="font-semibold text-right">
                                            {formatTime(totalDuration)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>

                            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                                        Attendance
                                    </h3>
                                    <Button
                                        size="xs"
                                        variant="outline"
                                        leftSection={<Download1 size={13} />}
                                        onClick={exportAttendanceCsv}
                                        disabled={attendanceRows.length === 0}
                                    >
                                        Export CSV
                                    </Button>
                                </div>
                                <div className="flex flex-col gap-2.5">
                                    {/* Checking this tab while a class is still live (before enough
                                        recording/presence data has accumulated) could show a real
                                        participant's duration as 00:00 - technically true at that
                                        instant, but reads as "they're absent" when they're actually
                                        mid-class. Below ~60s of real session length there's not
                                        enough signal for a meaningful reading yet, so show a
                                        calculating state instead of numbers that look alarmingly wrong. */}
                                    {totalDuration > 0 && totalDuration < 60 ? (
                                        <p className="text-xs text-slate-400 text-center py-4">
                                            Calculating attendance - check back in a moment.
                                        </p>
                                    ) : (
                                        <>
                                            {attendanceRows.map((row) => (
                                                <div
                                                    key={row.id}
                                                    className="flex items-center justify-between text-xs gap-2"
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold shrink-0">
                                                            {(row.name || "?").charAt(0).toUpperCase()}
                                                        </div>
                                                        <span className="truncate">
                                                            {row.name}
                                                            {row.role === "TEACHER" ? (
                                                                <span className="text-slate-400"> (Teacher)</span>
                                                            ) : null}
                                                            <span className="text-slate-400 font-mono text-[10px]"> [{shortId(row.id)}]</span>
                                                        </span>
                                                    </div>
                                                    <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
                                                        {formatTime(row.durationMs / 1000)}
                                                    </span>
                                                </div>
                                            ))}
                                            {attendanceRows.length === 0 && (
                                                <p className="text-xs text-slate-400 text-center py-4">
                                                    No presence data recorded for this session.
                                                </p>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col gap-2">
                                <Button
                                    fullWidth
                                    variant="outline"
                                    color="red"
                                    leftSection={<Trash1 size={14} />}
                                    onClick={() => setDeleteModalOpen(true)}
                                >
                                    Delete Recording
                                </Button>
                            </div>
                        </div>

                        <ConfirmModal
                            opened={deleteModalOpen}
                            onClose={() => setDeleteModalOpen(false)}
                            onConfirm={handleDeleteRecording}
                            loading={deleting}
                            danger
                            title="Delete this recording?"
                            message="This permanently removes the video/audio assets from storage and cannot be undone. Chat and whiteboard history are kept."
                            confirmLabel="Delete Recording"
                        />

                        <div
                            className={`flex-1 min-h-0 bg-slate-50 dark:bg-[#0F172A] p-4 overflow-y-auto ${activeTab === "people" ? "block" : "hidden"}`}
                        >
                            <div className="flex flex-col gap-3">
                                {visibleEntries.map((entry, idx) => {
                                    const isTeacher = entry.role === "TEACHER";
                                    const isAdmin = entry.role === "ADMIN";
                                    // Prettify name: 'surya-student' -> 'Surya'
                                    const rawName = entry.name.split("-")[0];
                                    const prettyName =
                                        rawName.charAt(0).toUpperCase() +
                                        rawName.slice(1);
                                    const displayName =
                                        entry.type === "CAMERA"
                                            ? isTeacher
                                                ? `${prettyName} (Host)`
                                                : prettyName
                                            : `${prettyName}'s Screen`;

                                    const initial = prettyName
                                        .charAt(0)
                                        .toUpperCase();
                                    const isPinned =
                                        pinnedIdentity ===
                                        `${entry.id}-${entry.type}`;
                                    // isRecordingLost keys are per identity+trackType - a
                                    // SCREEN entry's video is a "screen" track, not
                                    // "camera" (using "camera" unconditionally here used to
                                    // mean a lost screen-share segment never showed the
                                    // amber placeholder at all). Audio side matches: screen
                                    // tiles carry screen_audio, camera tiles carry mic.
                                    const videoTrackKind =
                                        entry.type === "SCREEN" ? "screen" : "camera";
                                    const audioTrackKind =
                                        entry.type === "SCREEN" ? "screen_audio" : "microphone";

                                    // Admin observers never had a track to begin with
                                    // (they never publish live) - same compact row
                                    // treatment as the live classroom's People tab
                                    // instead of a full empty video-sized placeholder.
                                    if (isAdmin && !entry.track) {
                                        // Admin observers never publish a camera, but they CAN have a
                                        // real recorded mic track (e.g. an admin sitting in and talking) -
                                        // the compact row used to drop entry.audioTrack on the floor
                                        // entirely, so even a correctly-matched recording never actually
                                        // played. Keep the thin row visually, just wire the audio in.
                                        return (
                                            <div
                                                key={`${entry.id}-${entry.type}`}
                                                className="relative rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700/50"
                                            >
                                                <div className="w-full flex items-center gap-3 px-3 py-2.5 bg-slate-100 dark:bg-slate-800/60">
                                                    <div className="w-8 h-8 shrink-0 rounded-full bg-slate-400 dark:bg-slate-600 flex items-center justify-center text-white font-bold text-xs">
                                                        {initial}
                                                    </div>
                                                    <span className="flex-1 min-w-0 truncate text-slate-800 dark:text-white text-xs font-medium">
                                                        {entry.name} <span className="font-mono text-slate-400 dark:text-slate-500 text-[10px]">[{shortId(entry.id)}]</span>
                                                    </span>
                                                    <span className="shrink-0 text-white text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-600">
                                                        Admin
                                                    </span>
                                                </div>
                                                {entry.audioTrack ? (
                                                    <AudioWithLoader
                                                        key={entry.audioTrack.url}
                                                        innerRef={(el) => {
                                                            if (el)
                                                                participantVideoRefs.current.set(
                                                                    `${entry.id}-${entry.type}-audio`,
                                                                    {
                                                                        element: el,
                                                                        trackStartedAt: entry.audioTrack.startedAt,
                                                                    },
                                                                );
                                                            else
                                                                participantVideoRefs.current.delete(
                                                                    `${entry.id}-${entry.type}-audio`,
                                                                );
                                                        }}
                                                        src={entry.audioTrack.url}
                                                        onLoadingChange={handleLoadingChange}
                                                        onDurationChange={(e) =>
                                                            handleLoadedMetadata(e, entry.audioTrack.url, entry.audioTrack.startedAt)
                                                        }
                                                    />
                                                ) : null}
                                            </div>
                                        );
                                    }

                                    // The pinned participant already has a live
                                    // VideoWithLoader/AudioWithLoader in the main
                                    // pane, pointed at the exact same signed URL.
                                    // Rendering a second full player here for them
                                    // double-fetches the same multi-hundred-MB file
                                    // AND races the shared `loadingKeys[src]` state
                                    // between the two independent elements - confirmed
                                    // via screenshot: the main-pane copy renders a
                                    // real frame and plays fine while this compact
                                    // copy's own onWaiting/onSeeking can leave the
                                    // shared key stuck true forever, showing a
                                    // permanent "Buffering…" lock even though
                                    // playback already works. Show a lightweight
                                    // static placeholder instead - no second fetch,
                                    // no shared-key race.
                                    if (isPinned) {
                                        return (
                                            <div
                                                key={`${entry.id}-${entry.type}`}
                                                className="relative rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 shadow-sm border border-sky-500"
                                            >
                                                <div className="w-full aspect-video flex flex-col items-center justify-center gap-2">
                                                    <div className="w-12 h-12 rounded-full bg-slate-400 flex items-center justify-center text-white font-bold text-lg">
                                                        {initial}
                                                    </div>
                                                    <span className="text-slate-800 dark:text-white text-xs font-medium">
                                                        {displayName}
                                                    </span>
                                                    <span className="text-sky-600 dark:text-sky-400 text-[11px] font-semibold">
                                                        Pinned in main view
                                                    </span>
                                                </div>
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setPinnedIdentity(null);
                                                    }}
                                                    className="absolute top-2 right-2 z-10 px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 backdrop-blur-md transition-all shadow-sm bg-sky-600 text-white border border-sky-500"
                                                    title="Unpin from center"
                                                >
                                                    <Pin size={10} className="fill-current rotate-45" />
                                                    <span>Pinned</span>
                                                </button>
                                            </div>
                                        );
                                    }

                                    return (
                                        <div
                                            key={`${entry.id}-${entry.type}`}
                                            className="relative rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700/50"
                                        >
                                            {entry.track ? (
                                                // Real live decode per tile (per user request - the earlier
                                                // static-thumbnail optimization avoided N simultaneous decodes,
                                                // but reads as a broken black video since there's no visual cue
                                                // it's intentional). Same VideoWithLoader/participantVideoRefs
                                                // wiring the pinned main-pane element uses, so syncVideoToTimeline
                                                // actually drives this tile too instead of leaving it frozen at
                                                // frame 0.
                                                <div className="w-full aspect-video relative bg-black">
                                                    <VideoWithLoader
                                                        key={entry.track.url}
                                                        innerRef={(el) => {
                                                            if (el)
                                                                participantVideoRefs.current.set(
                                                                    `${entry.id}-${entry.type}-video`,
                                                                    { element: el, trackStartedAt: entry.track.startedAt },
                                                                );
                                                            else
                                                                participantVideoRefs.current.delete(
                                                                    `${entry.id}-${entry.type}-video`,
                                                                );
                                                        }}
                                                        src={entry.track.url}
                                                        muted
                                                        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                                                        onLoadingChange={handleLoadingChange}
                                                        onDurationChange={(e) =>
                                                            handleLoadedMetadata(e, entry.track.url, entry.track.startedAt)
                                                        }
                                                    />
                                                    <div className="absolute bottom-2 left-2 bg-black/60 text-white text-[10px] font-medium px-2 py-0.5 rounded-md backdrop-blur-sm flex items-center gap-1 pointer-events-none">
                                                        {entry.type ===
                                                        "SCREEN" ? (
                                                            <Monitor
                                                                size={10}
                                                            />
                                                        ) : null}
                                                        {displayName}
                                                    </div>

                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setPinnedIdentity(
                                                                isPinned
                                                                    ? null
                                                                    : `${entry.id}-${entry.type}`,
                                                            );
                                                        }}
                                                        className={`absolute top-2 right-2 z-10 px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 backdrop-blur-md transition-all shadow-sm ${
                                                            isPinned
                                                                ? "bg-sky-600 text-white border border-sky-500"
                                                                : "bg-black/60 text-white/90 hover:bg-black/80 hover:scale-105 border border-white/10"
                                                        }`}
                                                        title={
                                                            isPinned
                                                                ? "Unpin from center"
                                                                : "Pin to center"
                                                        }
                                                    >
                                                        <Pin
                                                            size={10}
                                                            className={
                                                                isPinned
                                                                    ? "fill-current rotate-45"
                                                                    : ""
                                                            }
                                                        />
                                                        <span>
                                                            {isPinned
                                                                ? "Pinned"
                                                                : "Pin"}
                                                        </span>
                                                    </button>
                                                </div>
                                            ) : (
                                                <div
                                                    className={`w-full aspect-video flex flex-col items-center justify-center gap-2 ${
                                                        isGenuinelyLost(entry, videoTrackKind, entry.type === "SCREEN" ? "screenTracks" : "cameraTracks")
                                                            ? "bg-slate-100 dark:bg-slate-800/60 border border-dashed border-sky-300 dark:border-sky-800"
                                                            : "bg-slate-200 dark:bg-slate-800"
                                                    }`}
                                                >
                                                    <div className="w-12 h-12 rounded-full bg-slate-400 flex items-center justify-center text-white font-bold text-lg">
                                                        {initial}
                                                    </div>
                                                    <span className="text-slate-800 dark:text-white text-xs font-medium">
                                                        {displayName}
                                                    </span>
                                                    {isGenuinelyLost(entry, videoTrackKind, entry.type === "SCREEN" ? "screenTracks" : "cameraTracks") ? (
                                                        <span className="flex items-center gap-1 text-sky-600 dark:text-sky-400 text-[11px] font-medium text-center px-1 max-w-[180px]">
                                                            <IconVideoOff size={12} className="shrink-0" />
                                                            {diagnosticReasons.get(`${entry.id.toLowerCase()}:${videoTrackKind}`) ??
                                                                "This part wasn't recorded"}
                                                        </span>
                                                    ) : entry.type !== "SCREEN" && entry.audioTrack && !isGenuinelyLost(entry, audioTrackKind, "micTracks") ? (
                                                        // Camera off but the mic track is actually
                                                        // playing right now -- show a live talking
                                                        // indicator alongside the caption, same as
                                                        // a real classroom app.
                                                        <span className="flex flex-col items-center gap-1">
                                                            <AudioEqualizerBars isSpeaking={speakingKeys.has(entry.audioTrack.url)} />
                                                            <span className="text-slate-500 text-[11px] font-semibold">
                                                                Camera off
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-500 text-[11px] font-semibold">
                                                            {entry.type === "SCREEN" ? "Screen share off" : "Camera off"}
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            {entry.audioTrack ? (
                                                <AudioWithLoader
                                                    key={entry.audioTrack.url}
                                                    innerRef={(el) => {
                                                        if (el)
                                                            participantVideoRefs.current.set(
                                                                `${entry.id}-${entry.type}-audio`,
                                                                {
                                                                    element:
                                                                        el,
                                                                    trackStartedAt:
                                                                        entry
                                                                            .audioTrack
                                                                            .startedAt,
                                                                },
                                                            );
                                                        else
                                                            participantVideoRefs.current.delete(
                                                                `${entry.id}-${entry.type}-audio`,
                                                            );
                                                    }}
                                                    src={entry.audioTrack.url}
                                                    onLoadingChange={handleLoadingChange}
                                                    onDurationChange={(e) =>
                                                        handleLoadedMetadata(e, entry.audioTrack.url, entry.audioTrack.startedAt)
                                                    }
                                                    onSpeakingChange={(speaking) => handleSpeakingChange(entry.audioTrack.url, speaking)}
                                                />
                                            ) : isGenuinelyLost(entry, audioTrackKind, entry.type === "SCREEN" ? "screenAudioTracks" : "micTracks") ? (
                                                <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 text-sky-600 dark:text-sky-400 text-[10px] font-medium px-2 py-0.5 rounded-md backdrop-blur-sm">
                                                    <IconVolumeOff size={10} />
                                                    No audio recorded
                                                </div>
                                            ) : (
                                                <div className="absolute bottom-2 right-2 z-10 flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 text-[10px] font-medium px-2 py-0.5 rounded-md backdrop-blur-sm">
                                                    <IconMicrophoneOff size={10} />
                                                    Mic off
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                                {visibleEntries.length === 0 && (
                                    <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-600 gap-2">
                                        <Users size={28} className="opacity-40" />
                                        <p className="text-sm">Waiting for participants to join...</p>
                                    </div>
                                )}
                            </div>
                        </div>
                        <div
                            className={`flex-1 min-h-0 bg-slate-50 dark:bg-[#0F172A] p-4 flex flex-col gap-3 overflow-y-auto ${activeTab === "chat" ? "flex" : "hidden"}`}
                        >
                            {allChatMessages.filter((m) => ((m.timestamp || 0) - (sessionStart || 0)) / 1000 <= currentTime).length === 0 && (
                                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-600 gap-2">
                                    <MessageSquare size={28} className="opacity-40" />
                                    <p className="text-sm">No chat messages yet</p>
                                </div>
                            )}
                            {allChatMessages
                                .filter(
                                    (m) =>
                                        ((m.timestamp || 0) -
                                            (sessionStart || 0)) /
                                            1000 <=
                                        currentTime,
                                )
                                .map((msg) => {
                                    try {
                                        const trimmed = msg.content.trim();
                                        if (
                                            trimmed.startsWith("{") &&
                                            trimmed.endsWith("}")
                                        ) {
                                            const parsed = JSON.parse(trimmed);
                                            if (parsed.__system) {
                                                const formattedTime = new Date(
                                                    msg.createdAt,
                                                ).toLocaleTimeString([], {
                                                    hour: "2-digit",
                                                    minute: "2-digit",
                                                });
                                                // classroom-controllers.ts mirrors diagnostic
                                                // events (CONNECTION_QUALITY_POOR, TRACK_MUTED,
                                                // ROOM_RECONNECTING, ...) into chat history too --
                                                // this used to render ANY non-"joined" event as a
                                                // literal "left" pill with the raw LiveKit identity
                                                // as name. Only real joined/left get the join/leave
                                                // pill now; everything else gets its own honest
                                                // label, and the name comes from msg.senderName
                                                // (JOIN-resolved real name) not parsed.name (which
                                                // for these diagnostic types is the raw identity).
                                                if (parsed.event === "joined" || parsed.event === "left") {
                                                    const isJoin = parsed.event === "joined";
                                                    return (
                                                        <div
                                                            key={msg.id}
                                                            className="w-full flex items-center justify-center my-1 select-none"
                                                        >
                                                            <div
                                                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold ${
                                                                    isJoin
                                                                        ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/30"
                                                                        : "bg-slate-100 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 border border-slate-200/50 dark:border-slate-800/50"
                                                                }`}
                                                            >
                                                                <span
                                                                    className={`w-1.5 h-1.5 rounded-full ${isJoin ? "bg-emerald-500" : "bg-slate-400"}`}
                                                                />
                                                                <span>
                                                                    {msg.senderName || parsed.name || "User"}
                                                                </span>
                                                                <span className="font-normal">
                                                                    {isJoin ? "joined" : "left"}
                                                                </span>
                                                                <span className="text-slate-400 dark:text-slate-500 font-normal text-[10px] ml-1">
                                                                    {formattedTime}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                let text: string = parsed.event;
                                                let styleClass = "bg-slate-600 text-white";
                                                let dotClass = "bg-white/70";
                                                if (parsed.event === "CONNECTION_QUALITY_POOR") { text = "poor connection"; styleClass = "bg-amber-600 text-white"; dotClass = "bg-white/70"; }
                                                else if (parsed.event === "CONNECTION_QUALITY_RECOVERED") { text = "connection recovered"; styleClass = "bg-[#11224E] text-white"; dotClass = "bg-white/70"; }
                                                else if (parsed.event === "TRACK_MUTED") { text = "muted track"; }
                                                else if (parsed.event === "TRACK_UNMUTED") { text = "unmuted track"; }
                                                else if (parsed.event === "ROOM_RECONNECTING") { text = "reconnecting..."; styleClass = "bg-amber-600 text-white"; dotClass = "bg-white/70"; }
                                                else if (parsed.event === "ROOM_RECONNECTED") { text = "reconnected"; styleClass = "bg-emerald-600 text-white"; dotClass = "bg-white/70"; }
                                                else if (parsed.event === "ROOM_DISCONNECTED") { text = "disconnected"; styleClass = "bg-red-600 text-white"; dotClass = "bg-white/70"; }
                                                return (
                                                    <div
                                                        key={msg.id}
                                                        className="w-full flex items-center justify-center my-1 select-none"
                                                    >
                                                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold ${styleClass}`}>
                                                            <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                                                            <span>{msg.senderName || parsed.name || "User"}</span>
                                                            <span className="font-normal">{text}</span>
                                                            <span className="opacity-60 font-normal text-[10px] ml-1">{formattedTime}</span>
                                                        </div>
                                                    </div>
                                                );
                                            }
                                            if (parsed.__attachment) {
                                                return (
                                                    <div
                                                        key={msg.id}
                                                        className={`flex flex-col max-w-[85%] ${msg.senderRole === "TEACHER" ? "self-start" : "self-end items-end"}`}
                                                    >
                                                        <span className="text-[10px] text-slate-500 mb-0.5 px-1">
                                                            {msg.senderName}
                                                        </span>
                                                        <a
                                                            href={parsed.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className={`flex items-center gap-2 px-3 py-2 rounded-2xl text-xs shadow-sm ${msg.senderRole === "TEACHER" ? "bg-white dark:bg-slate-900 text-slate-850 dark:text-slate-100 rounded-tl-none" : "bg-sky-600 text-white rounded-tr-none"}`}
                                                        >
                                                            <Paperclip2 size={14} className="shrink-0" />
                                                            <span className="truncate max-w-[160px] font-semibold">
                                                                {parsed.fileName}
                                                            </span>
                                                        </a>
                                                        {parsed.text && (
                                                            <div
                                                                className={`mt-1 px-3.5 py-2 rounded-2xl text-xs shadow-sm ${msg.senderRole === "TEACHER" ? "bg-white dark:bg-slate-900 text-slate-850 dark:text-slate-100 rounded-tl-none" : "bg-sky-600 text-white rounded-tr-none"}`}
                                                            >
                                                                {parsed.text}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            }
                                        }
                                    } catch (e) {}

                                    return (
                                        <div
                                            key={msg.id}
                                            className={`flex flex-col max-w-[85%] ${msg.senderRole === "TEACHER" ? "self-start" : "self-end items-end"}`}
                                        >
                                            <span className="text-[10px] text-slate-500 mb-0.5 px-1">
                                                {msg.senderName}
                                            </span>
                                            <div
                                                className={`px-3.5 py-2 rounded-2xl text-xs shadow-sm ${msg.senderRole === "TEACHER" ? "bg-white dark:bg-slate-900 text-slate-850 dark:text-slate-100 rounded-tl-none" : "bg-sky-600 text-white rounded-tr-none"}`}
                                            >
                                                {msg.content}
                                            </div>
                                        </div>
                                    );
                                })}
                            <div ref={chatBottomRef} />
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
