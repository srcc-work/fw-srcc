"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { ConnectionQuality, RoomEvent, Track, TrackEvent } from "livekit-client";
import { setDiagnosticsContext, installGlobalErrorReporting, reportDiagnostic } from "@/lib/diagnostics";
import {
    useRoomContext,
    useTracks,
    useParticipants,
    ParticipantTile,
    AudioTrack,
    useIsSpeaking,
} from "@livekit/components-react";
import "@livekit/components-styles";
import dynamic from "next/dynamic";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useNotifications } from "@/lib/toast";
import { VerticalVideoLayout, isScreenPinKey, identityFromPinKey } from "./classroom/ParticipantTile";
import { ParticipantModerationMenu } from "./classroom/ParticipantModerationMenu";
import { TabPip } from "./classroom/TabPip";
import { UserMultiple1, Comment1, Play, ExpandSquare4, Close, InfoTriangle, Check, BarChart2 } from "@tailgrids/icons";
import { UploadCloud, Reload, ChevronLeft, ChevronRight, Trash1 } from "@tailgrids/icons";
import { Presentation, RecordDot, Spinner, ScreenShare } from "@/components/icons/ClassroomIcons";
const Users = (p: any) => <UserMultiple1 {...p} />;
const MessageSquare = (p: any) => <Comment1 {...p} />;
const MonitorPlay = (p: any) => <Play {...p} />;
const Maximize2 = (p: any) => <ExpandSquare4 {...p} />;
const Minimize2 = (p: any) => <ExpandSquare4 {...p} />;
const Eraser = (p: any) => <Trash1 {...p} />;
const Loader2 = (p: any) => <Spinner {...p} />;
const LayoutPanelLeft = (p: any) => <ChevronLeft {...p} />;
const X = (p: any) => <Close {...p} />;
const ChartBar = (p: any) => <BarChart2 {...p} />;

// Excalidraw's own default hamburger menu (Open/Save/Export/Find on canvas/
// Help/Reset canvas/Excalidraw links/...) is meant for a standalone
// whiteboard app - on a narrow (phone/tablet) viewport it opens as a sheet
// tall enough to cover most of the screen, on top of the toolbar this app
// already provides (Clear board/Record/etc in the header above).
//
// Overriding it via a separately `dynamic()`-imported <MainMenu> (each call
// re-invoking `import("@excalidraw/excalidraw")`) silently did NOT work -
// confirmed live, full default menu still rendered. Excalidraw wires
// MainMenu content through a React-context "tunnel" (tunnel-rat) established
// by <Excalidraw> itself; an empty <MainMenu/> also appears to hit its
// internal no-custom-menu fallback and render full defaults anyway. Loading
// both from the SAME resolved module inside one dynamic() factory, and
// giving MainMenu at least one real item (avoids the "empty menu -> use
// fallback" path), is what actually replaces the default with a minimal one.
const Excalidraw = dynamic(
    async () => {
        const { Excalidraw: RealExcalidraw, MainMenu } = await import("@excalidraw/excalidraw");
        return function ExcalidrawWithMinimalMenu(props: any) {
            return (
                <RealExcalidraw {...props}>
                    <MainMenu>
                        <MainMenu.DefaultItems.ToggleTheme />
                    </MainMenu>
                </RealExcalidraw>
            );
        };
    },
    { ssr: false },
);
import "@excalidraw/excalidraw/index.css";
import ClassroomChat, { type ClassroomChatHandle } from "./ClassroomChat";
import PollTeacherPanel from "./PollTeacherPanel";
import PollLeaderboardModal from "./PollLeaderboardModal";
import ClassroomControls from "./ClassroomControls";
import NetworkDiagnosisButton from "./NetworkDiagnosisButton";
import AudioWaveform from "./AudioWaveform";
import GracefulExitModal, { ExitState, TrackProgressRow, TRACK_LABEL, TRACK_ICON, shortIdentity } from "./GracefulExitModal";
import PreJoinScreen from "./PreJoinScreen";
import { UserProfileModal } from "@/components/UserProfileModal";
import { getWsBaseUrl } from "@/lib/portal";
import { ClientRecorder, TrackType as ClientTrackType } from "@/lib/clientRecorder";
import { createMicAudioGraph, type MicAudioGraphHandle } from "@/lib/micAudioGraph";
import { createEconomyAudioMixer, type EconomyAudioMixerHandle } from "@/lib/economyAudioMixer";
import {
    registerCompositorCallback,
    registerLayer,
    unregisterLayer,
    startCompositorDriver,
    setCameraSourceTrack,
    getCameraSourceElement,
    getActiveLayerCount,
    type CompositorDriver,
} from "@/lib/videoCompositor";

const EXIT_TIMEOUT_SEC = 90;

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL)
        return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined")
        return `http://${window.location.hostname}:3101`;
    return "http://localhost:3101";
};

// LiveKit's data-channel `publishData` hard-rejects any payload over 65535
// bytes ("Message too large") - the old chunking here capped each chunk at a
// fixed 50-element COUNT, not byte size, so a chunk containing even one
// heavy element (a long freehand stroke's point array, a long text element)
// could alone exceed the limit. Because the periodic full-resync heartbeat
// (see the interval below) unconditionally re-chunks the ENTIRE scene the
// same way every 8s, a board that ever crossed this once kept re-triggering
// the identical failure on every single heartbeat for the rest of the class
// - confirmed in prod via client_diagnostics: one class alone logged 1321
// "Message too large" UNHANDLED_REJECTION rows, one every ~8s for the whole
// session. Packing chunks by actual encoded byte size instead isolates any
// genuinely-oversized element into its own (still-failing, but isolated)
// chunk, so every other normal-sized element keeps syncing instead of the
// whole scene silently going stale.
const DATA_CHANNEL_BYTE_BUDGET = 55_000; // headroom under LiveKit's 65535 hard cap

function chunkElementsByByteBudget(
    elements: readonly any[],
    encoder: TextEncoder,
    makeChunkPayload: (chunk: any[], isFirstChunk: boolean) => any,
): { chunk: any[]; encoded: Uint8Array }[] {
    const chunks: { chunk: any[]; encoded: Uint8Array }[] = [];
    let current: any[] = [];
    for (const el of elements) {
        const candidate = [...current, el];
        const candidateBytes = encoder.encode(
            JSON.stringify(makeChunkPayload(candidate, chunks.length === 0)),
        );
        if (candidateBytes.length > DATA_CHANNEL_BYTE_BUDGET && current.length > 0) {
            chunks.push({
                chunk: current,
                encoded: encoder.encode(JSON.stringify(makeChunkPayload(current, chunks.length === 0))),
            });
            current = [el];
        } else {
            current = candidate;
        }
    }
    if (current.length > 0) {
        chunks.push({
            chunk: current,
            encoded: encoder.encode(JSON.stringify(makeChunkPayload(current, chunks.length === 0))),
        });
    }
    return chunks;
}

// ParticipantTileItem/VerticalVideoLayout extracted to
// components/classroom/ParticipantTile.tsx (shared with StudentClassroom.tsx,
// and the attachment point for the teacher-only moderation buttons below).

export default function TeacherClassroom({
    classId,
    session,
    avatarUrl,
    classTitle,
    onEndClassRequest,
    recordingMode,
    recordingEnabled,
    whiteboardMode,
}: {
    classId: string;
    session: any;
    avatarUrl?: string | null;
    classTitle?: string;
    // Hits /teacher/classes/:id/end server-side - does NOT itself navigate or
    // disconnect; the caller (this component) decides when it's actually safe
    // to leave (blocked on any pending client-mode recording upload) and
    // triggers the real room.disconnect() itself via startGracefulExit.
    onEndClassRequest: () => Promise<void>;
    // 'client' = this browser captures/uploads every participant's tracks -
    // see @/lib/clientRecorder. 'economy' = same browser/direct-S3 path, but
    // only the screenshare + a client-mixed teacher+student audio track gets
    // recorded (see @/lib/economyAudioMixer) - camera/mic tracks are never
    // individually recorded. 'livekit'/undefined = today's server-side egress
    // path, entirely unchanged.
    recordingMode?: "livekit" | "client" | "economy";
    // From classes.recordingEnabled (teacherJoinRoom's response) - gates the
    // client-mode auto-arm effect below. The livekit path's equivalent
    // auto-start already happens server-side in teacherJoinRoom.
    recordingEnabled?: boolean;
    // 'screenshare' = this class's whiteboard only ever reaches students via a
    // real screenshare track - no live data-channel sync, no WS relay writes.
    // 'whiteboard'/undefined = today's live-sync behavior, entirely unchanged.
    whiteboardMode?: "whiteboard" | "screenshare";
}) {
    const room = useRoomContext();
    const { localParticipant } = room;
    const isScreenshareWhiteboard = whiteboardMode === "screenshare";

    // One-time nudge at the start of a screenshare-mode class -- the "Share
    // Whiteboard" button sits quietly at the top of the toolbar and is easy to
    // miss the first time, unlike the always-front-and-center Excalidraw
    // canvas in classic whiteboard mode. Shown once per room join, dismissed
    // either by sharing right away or by clicking past it.
    const [showScreenshareNudge, setShowScreenshareNudge] = useState(false);
    useEffect(() => {
        if (isScreenshareWhiteboard) setShowScreenshareNudge(true);
    }, [isScreenshareWhiteboard]);

    const startWhiteboardScreenshare = useCallback(async () => {
        try {
            await localParticipant.setScreenShareEnabled(true, {
                video: { displaySurface: "monitor" },
            });
        } catch (err) {
            console.warn("[Whiteboard] Share Whiteboard failed:", err);
        }
    }, [localParticipant]);

    useEffect(() => {
        installGlobalErrorReporting();
        setDiagnosticsContext(classId, () => session?.access_token);
        return () => setDiagnosticsContext(null, () => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [classId]);

    const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);
    const historyFetchedRef = useRef(false);
    const qualityRef = useRef<Map<string, ConnectionQuality>>(new Map());
    // The mic audio graph's published output track (loudness-normalized +
    // voice-gated) once wired - clientRecorder.ts's mic-job getTrack()
    // closure checks this first, falling back to the plain published track
    // when the graph isn't active (unsupported browser, setup failed, or
    // simply not wired up yet). Cleared on teardown so a stale track never
    // gets handed to the recorder after the graph itself is gone.
    const micGraphOutputTrackRef = useRef<MediaStreamTrack | null>(null);
    const micGraphHandleRef = useRef<MicAudioGraphHandle | null>(null);
    // True while the teacher is muted but the mute-immune monitor tap (see
    // micAudioGraph.ts - a clone of the raw pre-Krisp track, taken before
    // any mute, so it keeps carrying real content through mute unlike the
    // published chain) reads above a talking threshold. Drives the nudge
    // Tooltip on the mic button in ClassroomControls.
    const [micMutedButTalking, setMicMutedButTalking] = useState(false);

    // Video compositor addons (#7 watermark, #8 webcam PiP on screen-share,
    // #10 live captions) - see @/lib/videoCompositor. Off by default; each
    // toggle registers/unregisters a canvas layer, which the compositor's
    // idle-cost guard turns into attach/detach of an actual LiveKit
    // TrackProcessor (zero draw-loop cost while every toggle is off).
    const [effectsState, setEffectsState] = useState({
        watermark: false,
        pip: false,
        captions: false,
    });
    // Latest live caption text, read by the caption canvas layer every draw
    // tick - not React state, since it updates far faster (every partial
    // SpeechRecognition result) than a re-render should ever need to run.
    const captionTextRef = useRef("");
    const captionsProducerRef = useRef<{ stop: () => void } | null>(null);
    const teacherNameRef = useRef(localParticipant.name || "Teacher");
    teacherNameRef.current = localParticipant.name || "Teacher";
    // Compositor drivers run OUTSIDE LiveKit's setProcessor() slot (see
    // videoCompositor.ts) - their output is pushed directly onto the sender,
    // which clientRecorder.ts's getTrack live-getter closures can't see on
    // their own (that getter only tracks processor.processedTrack, not a
    // manual sender.replaceTrack bypass). These refs are what let the
    // camera/screen job closures below pick up the composited output,
    // mirroring micGraphOutputTrackRef's exact role for audio.
    const cameraCompositorDriverRef = useRef<CompositorDriver | null>(null);
    const screenCompositorDriverRef = useRef<CompositorDriver | null>(null);
    const cameraCompositorOutputTrackRef = useRef<MediaStreamTrack | null>(null);
    const screenCompositorOutputTrackRef = useRef<MediaStreamTrack | null>(null);
    // #1 background blur / #1b custom background image - both
    // track.setProcessor()-based (like Krisp); see toggleBlur/
    // setBackgroundImage below for why neither can just be another
    // compositor layer.
    const [blurOn, setBlurOn] = useState(false);
    const [bgImagePath, setBgImagePath] = useState<string | null>(null);

    // Single source of truth for "what track should the recorder actually
    // capture for this LOCAL track type" - mic prefers the audio graph's
    // output, camera/screen prefer their compositor's output, once wired.
    // Both are manual sender.replaceTrack() bypasses invisible to
    // pub.track.mediaStreamTrack's own live-getter (that getter only knows
    // about track.setProcessor()'s processedTrack), so the recorder needs
    // these refs checked explicitly, falling back to the plain published
    // track when no addon is wired. MUST be used by every call site that
    // enqueues a LOCAL track (handleLocalPublished below AND
    // handleStartRecordingClient's scanParticipant far below) - a second,
    // independent closure that skips this (as scanParticipant's used to)
    // silently re-wins the recorder's dedup-by-identity+trackType race
    // whenever Record is clicked before the addon had a chance to attach,
    // recording raw/Krisp-only audio or unwatermarked video despite the
    // toggle showing "on" and the live view looking correct. Confirmed live
    // via background-blur-qa.spec.ts: watermark was already missing from
    // the recorded file at frame 10 (before blur was ever toggled), tracing
    // back to exactly this drift.
    const buildLocalGetTrack = useCallback(
        (trackType: ClientTrackType, pub: any): (() => MediaStreamTrack | undefined) => {
            if (trackType === "microphone") {
                return () => micGraphOutputTrackRef.current ?? pub.track?.mediaStreamTrack;
            }
            if (trackType === "camera") {
                return () => cameraCompositorOutputTrackRef.current ?? pub.track?.mediaStreamTrack;
            }
            if (trackType === "screen") {
                return () => screenCompositorOutputTrackRef.current ?? pub.track?.mediaStreamTrack;
            }
            return () => pub.track?.mediaStreamTrack;
        },
        [],
    );

    const sentFileIdsRef = useRef<Set<string>>(new Set());
    // Scratch accumulator used only while replaying history on join - files
    // referencing S3 (`s3Path`, no `dataURL`) collected across every event
    // row get hydrated in one batched sign call by hydrateAndAddFiles below,
    // rather than one request per image.
    const pendingFileHydrationRef = useRef<any[]>([]);
    // fileId -> its S3 reference once uploadAndRelayFiles finishes offloading
    // it. Consulted by the REQUEST_SYNC catch-up reply below so a late
    // joiner also gets the tiny reference instead of the raw dataURL -
    // otherwise a single pasted image's base64 can exceed LiveKit's
    // publishData message-size limit on its own (this is what actually
    // caused the "broken image" icon students used to see: the send
    // silently failed and retried forever, never succeeding since the
    // payload never got smaller).
    const uploadedFileRefRef = useRef<Map<string, { mimeType: string; created: number; s3Path: string }>>(new Map());

    // Full-board broadcast, shared by the REQUEST_SYNC reply (a viewer asks
    // to catch up) and MY OWN RoomEvent.Reconnected handler further down: any
    // onChange diff I tried to publishData while my own connection was
    // dropping got silently discarded, not queued, so every still-connected
    // viewer's canvas may have quietly drifted from mine during that gap -
    // this re-broadcasts the true current state to everyone once I'm back.
    const broadcastFullSync = useCallback(() => {
        if (!excalidrawAPI || isScreenshareWhiteboard) return;
        const elements = excalidrawAPI.getSceneElements();
        const currentAppState = excalidrawAPI.getAppState();
        const files = Object.values(excalidrawAPI.getFiles()).map((f: any) =>
            uploadedFileRefRef.current.has(f.id)
                ? { id: f.id, ...uploadedFileRefRef.current.get(f.id) }
                : f,
        );
        const encoder = new TextEncoder();
        const viewport = {
            scrollX: currentAppState.scrollX,
            scrollY: currentAppState.scrollY,
            zoom: currentAppState.zoom?.value ?? 1,
        };
        const makePayload = (chunk: any[], isFirst: boolean) => ({
            type: "EXCALIDRAW_SYNC",
            elements: chunk,
            files: isFirst && files.length > 0 ? files : undefined,
            viewport: isFirst ? viewport : undefined,
            timestamp: Date.now(),
        });
        const syncChunks = elements.length > 0
            ? chunkElementsByByteBudget(elements, encoder, makePayload)
            : [{ chunk: [] as any[], encoded: encoder.encode(JSON.stringify(makePayload([], true))) }];
        (async () => {
            for (const { chunk, encoded } of syncChunks) {
                try {
                    await room.localParticipant.publishData(encoded, { reliable: true });
                } catch (err) {
                    console.warn("[Whiteboard] full-sync broadcast chunk failed:", err);
                    reportDiagnostic("WHITEBOARD_PUBLISH_REJECTED", "warning", String((err as any)?.message ?? err), { context: "full-sync-broadcast", chunkElementCount: chunk.length, chunkBytes: encoded.length });
                }
            }
        })();
    }, [excalidrawAPI, isScreenshareWhiteboard, room]);

    // Live peer sync (LiveKit publishData) tracks each element's last-sent
    // versionNonce so it only ever ships what actually changed since the
    // previous tick - see the onChange handler below for why full-scene
    // resend on every tick was silently losing/delaying updates.
    const lastSentVersionsRef = useRef<Map<string, number>>(new Map());
    // When the RTCDataChannel's send queue saturates, publishData starts
    // throwing on every call -- retrying next tick anyway (diff keeps
    // growing every 60ms while congested) just amplifies the storm instead
    // of letting the queue drain. These back off publishLiveSync entirely
    // for a bit on "send queue is full", escalating on repeat failures and
    // resetting on the next success; the 8s full-resync heartbeat covers
    // whatever ticks got skipped in the meantime.
    const liveSyncBackoffUntilRef = useRef(0);
    const liveSyncBackoffMsRef = useRef(500);
    // Same versionNonce-diffing as the live-peer map above, but for the
    // persistence (WS relay -> DB) channel - kept separate because it runs on
    // a different throttle/interval cadence than live sync, so "changed since
    // last sent" means something different on each channel. See the onChange
    // handler's persistence block for why this exists: DB rows used to always
    // carry the full scene, which grew unboundedly for a long, heavily-drawn
    // class (one prod class alone reached ~1.4GB of stored whiteboard history,
    // OOM-crashing the EC2 box on replay - see 2026-08-22 incident notes).
    const lastRelaySentVersionsRef = useRef<Map<string, number>>(new Map());
    const lastRelayKeyframeAtRef = useRef(0);
    const lastLivePublishAtRef = useRef(0);
    const pendingLiveFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const latestLiveViewportRef = useRef<{ scrollX: number; scrollY: number; zoom: number } | null>(null);
    const [syncState, setSyncState] = useState<
        "idle" | "syncing" | "success" | "error"
    >("idle");
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [selectedProfile, setSelectedProfile] = useState<
        { id: string; role: string; name: string } | null
    >(null);

    // Pre-join
    const [joined, setJoined] = useState(false);

    // Purely presentational elapsed-session clock for the classroom header -
    // starts counting the moment the teacher actually joins (not room creation).
    const [elapsedSec, setElapsedSec] = useState(0);
    useEffect(() => {
        if (!joined) return;
        const start = Date.now();
        const interval = setInterval(() => {
            setElapsedSec(Math.floor((Date.now() - start) / 1000));
        }, 1000);
        return () => clearInterval(interval);
    }, [joined]);
    const formatElapsed = (secs: number) => {
        const m = Math.floor(secs / 60)
            .toString()
            .padStart(2, "0");
        const s = (secs % 60).toString().padStart(2, "0");
        return `${m}:${s}`;
    };

    // Exit gate
    const [exitState, setExitState] = useState<ExitState>("IDLE");
    const [countdown, setCountdown] = useState(EXIT_TIMEOUT_SEC);
    const [pendingTracks, setPendingTracks] = useState<string[]>([]);
    const [isClassEnding, setIsClassEnding] = useState(false);
    const [endedByAdmin, setEndedByAdmin] = useState(false);
    const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
    // "Leave or End Session?" picker - previously lived at the page level and
    // bypassed the graceful-exit wait entirely (router.push straight after
    // clicking); moved in here so both choices route through the same
    // startGracefulExit gate as the ClassroomControls Leave button, since a
    // client-mode class can't let ANY exit path skip the upload wait.
    const [showEndModal, setShowEndModal] = useState(false);
    // Re-entrancy guard for startGracefulExit - "End Session for Everyone"
    // calls it directly after onEndClassRequest() resolves, AND the server's
    // broadcast-class-ending WS event (sent to the whole room, including the
    // teacher who just ended it) echoes back to this same tab's class_ending
    // handler below, which also calls startGracefulExit. A ref (not
    // exitState itself - setState is async/batched, so a same-tick second
    // call could still read the stale "IDLE" value) makes the second call an
    // outright no-op instead of racing finalizeAll(): finalizeJob's own
    // per-job `finalizing` flag treats an already-in-progress job as done
    // and returns immediately, so a second finalizeAll() resolves in ~0ms
    // while the real upload from the first call is still running - the
    // second call's 800ms setTimeout(() => room.disconnect()) then fires and
    // tears down the connection well before /api/client-recording/complete
    // ever lands, leaving class_recordings.endedAt permanently null for
    // client/economy-mode recordings.
    const gracefulExitInFlightRef = useRef(false);

    // Client-side recording (recordingMode === 'client') - see @/lib/clientRecorder.
    // null when in LiveKit mode (the entire rest of this component's existing
    // egress-queue/webhook-driven flow is untouched).
    const clientRecorderRef = useRef<ClientRecorder | null>(null);
    const [clientProgress, setClientProgress] = useState<TrackProgressRow[]>([]);
    // Toolbar dropdown showing live queued/uploading/saved counts WHILE the
    // class is running - clientProgress already updates live via the
    // recorder's onProgress callback, but previously nothing rendered it
    // until the end-of-class blocking modal. Teachers asked to see this
    // in-session, not just discover it at exit.
    const [showQueuePanel, setShowQueuePanel] = useState(false);

    // Incidents
    const [incidents, setIncidents] = useState<string[]>([]);

    // Tracks this participant's own camera/mic that are currently queued for
    // recording but haven't started yet - Leave/End stays disabled while this is
    // non-empty, so nobody can leave before their own track has even had a turn.
    const [queuedTrackTypes, setQueuedTrackTypes] = useState<string[]>([]);
    // Recording is opt-in: it only begins when the teacher presses Record
    // (/api/start-recording). Publishing a track no longer means it's being
    // recorded, so the Leave/End gate and the "Recording" indicator must key
    // off whether recording is genuinely active, not off having published.
    // Flipped true the first time a recording lifecycle event arrives.
    const [recordingActive, setRecordingActive] = useState(false);
    const recordingActiveRef = useRef(false);
    recordingActiveRef.current = recordingActive;

    // Kept in a ref so the ClientRecorder's getAuthToken closure always reads
    // the latest token without needing to be torn down/rebuilt on refresh.
    const sessionRef = useRef(session);
    sessionRef.current = session;

    // Instantiate once per room (not per render) - destroyed on unmount/classId
    // change. LiveKit-mode classes never construct one at all. Economy mode
    // reuses the exact same ClientRecorder engine (upload queue, retry,
    // finalize) - only what gets enqueue()'d differs, see the economy-mode
    // effect further below.
    useEffect(() => {
        if (recordingMode !== "client" && recordingMode !== "economy") return;
        const recorder = new ClientRecorder({
            classId,
            apiBase: getApiBaseUrl(),
            getAuthToken: () => sessionRef.current?.access_token,
            onProgress: (rows) => {
                setClientProgress(rows);
                // Client-mode's own "a track actually started recording" signal --
                // the queuedTrackTypes-clearing WS handler below only ever fires
                // for the LiveKit-egress 'recording_started' event (published by
                // recording-service's egress path), which never happens in
                // client mode, so without this the Leave/End gate stayed stuck
                // on "waiting to start" forever even after recording had long
                // since begun and finished.
                setQueuedTrackTypes((prev) => {
                    if (prev.length === 0) return prev;
                    const startedTypes = new Set<string>(
                        rows
                            .filter((r) => r.identity === localParticipant.identity && r.status !== "queued")
                            .map((r) => r.trackType),
                    );
                    if (startedTypes.size === 0) return prev;
                    return prev.filter((t) => !startedTypes.has(t));
                });
            },
            getAudioStats: (identity, trackType) => {
                if (trackType !== "microphone" || identity !== localParticipant.identity) return null;
                return micGraphHandleRef.current?.getAudioStats() ?? null;
            },
            onDiagnostic: (eventType, severity, message, metadata) =>
                reportDiagnostic(eventType, severity, message, metadata, localParticipant.identity),
        });
        clientRecorderRef.current = recorder;
        return () => {
            recorder.destroy();
            clientRecorderRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recordingMode, classId]);

    // Economy mode: mixer lives for the whole class (collects every mic
    // track that comes and goes), but the recorder job itself only spans
    // however long a screenshare is actually live - camera/mic keep
    // streaming live to every viewer exactly as normal either way, only the
    // screenshare (+ mixed audio) ever gets written to a recording. See
    // @/lib/economyAudioMixer.
    const economyMixerRef = useRef<EconomyAudioMixerHandle | null>(null);
    useEffect(() => {
        if (recordingMode !== "economy") return;
        const mixer = createEconomyAudioMixer();
        economyMixerRef.current = mixer;
        return () => {
            mixer?.destroy();
            economyMixerRef.current = null;
        };
    }, [recordingMode]);

    // Mic audio graph teardown on unmount - a live-call quality feature, not
    // tied to recording mode, so it's not covered by the ClientRecorder
    // effect above. handleLocalUnpublished already destroys it on a normal
    // mic-off/leave; this is the backstop for an unclean unmount (tab close,
    // navigation) that skips that event.
    useEffect(() => {
        return () => {
            micGraphHandleRef.current?.destroy();
            micGraphHandleRef.current = null;
            micGraphOutputTrackRef.current = null;
        };
    }, []);

    // Mic-mute nudge: while muted, poll the mute-immune monitor tap (reads
    // real content even though LiveKit's own mute silences the published
    // chain - see micAudioGraph.ts's module comment) and flag it when the
    // teacher is clearly still talking. RMS threshold picked well above the
    // graph's own SILENCE_RMS_THRESHOLD (0.02, tuned for an already-
    // compressed/Krisp'd signal) - this taps the RAW track before any of
    // that processing, so ambient room noise alone shouldn't false-trigger.
    useEffect(() => {
        const MUTED_TALKING_RMS_THRESHOLD = 0.04;
        const POLL_MS = 300;
        const interval = setInterval(() => {
            const handle = micGraphHandleRef.current;
            if (!handle || localParticipant.isMicrophoneEnabled) {
                setMicMutedButTalking(false);
                return;
            }
            setMicMutedButTalking(handle.getMonitorRms() > MUTED_TALKING_RMS_THRESHOLD);
        }, POLL_MS);
        return () => clearInterval(interval);
    }, [localParticipant]);

    // Draw functions for the three optional compositor layers - pure
    // functions of the canvas + current effect state/refs, registered into
    // videoCompositor.ts's per-source layer registry by toggleEffect below.
    // Defined once via useCallback (not per-toggle) so registerLayer/
    // unregisterLayer always see the same function identity.
    const watermarkDraw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const text = `SRCC · ${teacherNameRef.current} · ${new Date().toLocaleTimeString()}`;
        ctx.save();
        ctx.font = `${Math.max(13, Math.round(h * 0.024))}px sans-serif`;
        ctx.textBaseline = "bottom";
        ctx.textAlign = "right";
        const metrics = ctx.measureText(text);
        const padX = 10;
        const boxH = Math.max(20, Math.round(h * 0.036));
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(w - metrics.width - padX * 2 - 8, h - boxH - 8, metrics.width + padX * 2, boxH);
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.fillText(text, w - padX - 8, h - 8 - (boxH - 14) / 2);
        ctx.restore();
    }, []);

    const pipDraw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const camEl = getCameraSourceElement();
        if (!camEl || camEl.readyState < 2 || !camEl.videoWidth) return;
        const bubbleW = Math.round(w * 0.2);
        const aspect = camEl.videoWidth / camEl.videoHeight;
        const bubbleH = Math.round(bubbleW / aspect);
        const margin = 16;
        const x = w - bubbleW - margin;
        const y = h - bubbleH - margin;
        ctx.save();
        ctx.drawImage(camEl, x, y, bubbleW, bubbleH);
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, bubbleW, bubbleH);
        ctx.restore();
    }, []);

    const captionsDraw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const text = captionTextRef.current;
        if (!text) return;
        ctx.save();
        ctx.font = `${Math.max(15, Math.round(h * 0.032))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const maxWidth = w * 0.82;
        let display = text;
        while (ctx.measureText(display).width > maxWidth && display.length > 8) {
            display = display.slice(display.length - Math.floor(display.length * 0.85));
        }
        const metrics = ctx.measureText(display);
        const padX = 14;
        const boxH = Math.max(24, Math.round(h * 0.045));
        const boxY = h - 20;
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(w / 2 - metrics.width / 2 - padX, boxY - boxH, metrics.width + padX * 2, boxH);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(display, w / 2, boxY - (boxH - 16) / 2);
        ctx.restore();
    }, []);

    // Confirmed live (raw-pixel dump of the actual decoded <video> frame,
    // bypassing any CSS object-fit/crop ambiguity): sender.replaceTrack()
    // DOES reach remote subscribers correctly - the composited output was
    // always visible on a REMOTE viewer's tile. What's broken is that the
    // teacher's OWN self-view tile never reflected it: LiveKit's
    // <ParticipantTile>/track.attach() always binds a video element to
    // `_mediaStreamTrack`/processor output, with zero awareness of our
    // sender-level bypass - so toggling an effect visibly does nothing on
    // the teacher's own screen even though students already see it,
    // reading as "nothing happened". Fix: after every replaceTrack, also
    // walk the track's already-attached DOM elements (LiveKit maintains
    // this list itself, see Track.attachedElements) and point them at the
    // same output, so the local tile is WYSIWYG with what's published.
    const syncLocalPreviewElements = (pub: any, track: MediaStreamTrack | null) => {
        const stream = track ? new MediaStream([track]) : null;
        for (const el of pub?.track?.attachedElements ?? []) {
            try {
                el.srcObject = stream;
            } catch {
                // best-effort - a detached/mid-teardown element can throw, harmless
            }
        }
    };

    const activateCameraCompositor = useCallback(async (pub: any) => {
        const inputTrack = pub.track.mediaStreamTrack;
        if (!inputTrack) return;
        const driver = await startCompositorDriver("camera", inputTrack);
        cameraCompositorDriverRef.current = driver;
        cameraCompositorOutputTrackRef.current = driver.outputTrack;
        await pub.track.sender?.replaceTrack(driver.outputTrack);
        syncLocalPreviewElements(pub, driver.outputTrack);
    }, []);
    const deactivateCameraCompositor = useCallback(async (pub: any) => {
        cameraCompositorDriverRef.current?.stop();
        cameraCompositorDriverRef.current = null;
        cameraCompositorOutputTrackRef.current = null;
        const raw = pub.track.mediaStreamTrack ?? null;
        await pub.track.sender?.replaceTrack(raw);
        syncLocalPreviewElements(pub, raw);
    }, []);
    const activateScreenCompositor = useCallback(async (pub: any) => {
        const inputTrack = pub.track.mediaStreamTrack;
        if (!inputTrack) return;
        const driver = await startCompositorDriver("screen", inputTrack);
        screenCompositorDriverRef.current = driver;
        screenCompositorOutputTrackRef.current = driver.outputTrack;
        await pub.track.sender?.replaceTrack(driver.outputTrack);
        syncLocalPreviewElements(pub, driver.outputTrack);
    }, []);
    const deactivateScreenCompositor = useCallback(async (pub: any) => {
        screenCompositorDriverRef.current?.stop();
        screenCompositorDriverRef.current = null;
        screenCompositorOutputTrackRef.current = null;
        const raw = pub.track.mediaStreamTrack ?? null;
        await pub.track.sender?.replaceTrack(raw);
        syncLocalPreviewElements(pub, raw);
    }, []);

    // Wires videoCompositor.ts's idle-cost guard to a real bypass attach/
    // detach: fires only on a 0->1 / 1->0 layer-count transition for each
    // source, so toggling a second effect on/off while one is already
    // active does NOT re-attach (registerLayer/unregisterLayer already
    // dedupe that - only the FIRST registration and the LAST unregistration
    // ever reach here). Driver output is applied via sender.replaceTrack(),
    // NOT track.setProcessor() - see videoCompositor.ts's own comment for
    // why (that slot is reserved for #1's background blur on camera).
    useEffect(() => {
        registerCompositorCallback("camera", async (active) => {
            const pub = localParticipant.getTrackPublication(Track.Source.Camera);
            if (!pub?.track) return;
            try {
                if (active) await activateCameraCompositor(pub);
                else await deactivateCameraCompositor(pub);
            } catch (err) {
                console.error("[Video] compositor toggle failed for camera:", err);
            }
        });
        registerCompositorCallback("screen", async (active) => {
            const pub = localParticipant.getTrackPublication(Track.Source.ScreenShare);
            if (!pub?.track) return;
            try {
                if (active) await activateScreenCompositor(pub);
                else await deactivateScreenCompositor(pub);
            } catch (err) {
                console.error("[Video] compositor toggle failed for screen:", err);
            }
        });

        // A camera/screen track can (re)publish AFTER a layer is already
        // toggled on (e.g. camera turned off then back on mid-class with
        // watermark still enabled) - the 0->1 transition above only fires
        // once per toggle, not per publish, so newly (re)published tracks
        // need their own attach check here. Also feeds #8's camera-source
        // <video> element, independent of whether the camera compositor
        // itself is active, since PiP needs camera frames even with no
        // camera-side layer registered. Note: #1 background blur is NOT
        // reapplied here on republish (matches this codebase's existing
        // Krisp scope, which also only attaches at initial join) - a known,
        // documented limitation rather than a silent gap.
        //
        // Also self-heals against LiveKit's OWN internal pauseUpstream()/
        // resumeUpstream() (confirmed in livekit-client source: fired from a
        // native MediaStreamTrack 'mute'/'unmute' event on the RAW track -
        // e.g. a real webcam briefly muting itself under load - completely
        // independent of our bypass) - resumeUpstream() unconditionally
        // does `sender.replaceTrack(this.mediaStreamTrack)`, i.e. the RAW
        // track, silently clobbering our composited output back to plain
        // camera with zero error. TrackEvent.UpstreamResumed re-applies
        // whichever compositor is currently supposed to be active.
        const handleLocalPublished = async (pub: any) => {
            if (pub.track?.source === Track.Source.Camera) {
                setCameraSourceTrack(pub.track.mediaStreamTrack ?? null);
                if (getActiveLayerCount("camera") > 0) {
                    try {
                        await activateCameraCompositor(pub);
                    } catch (err) {
                        console.error("[Video] compositor attach failed for camera:", err);
                    }
                }
                pub.track.on(TrackEvent.UpstreamResumed, () => {
                    if (getActiveLayerCount("camera") > 0 && cameraCompositorOutputTrackRef.current) {
                        pub.track.sender?.replaceTrack(cameraCompositorOutputTrackRef.current);
                        syncLocalPreviewElements(pub, cameraCompositorOutputTrackRef.current);
                    }
                });
            }
            if (pub.track?.source === Track.Source.ScreenShare) {
                if (getActiveLayerCount("screen") > 0) {
                    try {
                        await activateScreenCompositor(pub);
                    } catch (err) {
                        console.error("[Video] compositor attach failed for screen:", err);
                    }
                }
                pub.track.on(TrackEvent.UpstreamResumed, () => {
                    if (getActiveLayerCount("screen") > 0 && screenCompositorOutputTrackRef.current) {
                        pub.track.sender?.replaceTrack(screenCompositorOutputTrackRef.current);
                        syncLocalPreviewElements(pub, screenCompositorOutputTrackRef.current);
                    }
                });
            }
        };
        const handleLocalUnpublished = (pub: any) => {
            if (pub.track?.source === Track.Source.Camera) {
                setCameraSourceTrack(null);
                cameraCompositorDriverRef.current?.stop();
                cameraCompositorDriverRef.current = null;
                cameraCompositorOutputTrackRef.current = null;
            }
            if (pub.track?.source === Track.Source.ScreenShare) {
                screenCompositorDriverRef.current?.stop();
                screenCompositorDriverRef.current = null;
                screenCompositorOutputTrackRef.current = null;
            }
        };
        room.on(RoomEvent.LocalTrackPublished, handleLocalPublished);
        room.on(RoomEvent.LocalTrackUnpublished, handleLocalUnpublished);
        return () => {
            room.off(RoomEvent.LocalTrackPublished, handleLocalPublished);
            room.off(RoomEvent.LocalTrackUnpublished, handleLocalUnpublished);
        };
    }, [room, localParticipant, activateCameraCompositor, deactivateCameraCompositor, activateScreenCompositor, deactivateScreenCompositor]);

    // Tab-backgrounding freeze fix: the compositor's draw loop is entirely
    // JS-driven (rVFC/rAF onto a <canvas>) - when the tab is hidden, Chrome
    // throttles both to near-zero, so the canvas (and therefore the
    // published/recorded output, since canvas.captureStream() IS the sent
    // track) visibly freezes on whatever frame was last drawn, for as long
    // as the tab stays backgrounded. A raw camera/screen MediaStreamTrack
    // has no such problem (capture keeps running at the hardware/OS level
    // regardless of JS throttling), so the fix is to temporarily fall back
    // to the raw track while hidden - live but effect-less - rather than
    // publish a frozen frame, then re-attach a fresh driver on return.
    useEffect(() => {
        const onVisibilityChange = async () => {
            const camPub = localParticipant.getTrackPublication(Track.Source.Camera);
            const screenPub = localParticipant.getTrackPublication(Track.Source.ScreenShare);
            if (document.hidden) {
                if (cameraCompositorDriverRef.current && camPub?.track) {
                    await deactivateCameraCompositor(camPub).catch(() => {});
                }
                if (screenCompositorDriverRef.current && screenPub?.track) {
                    await deactivateScreenCompositor(screenPub).catch(() => {});
                }
            } else {
                if (getActiveLayerCount("camera") > 0 && camPub?.track && !cameraCompositorDriverRef.current) {
                    await activateCameraCompositor(camPub).catch((err) => console.error("[Video] compositor re-attach failed for camera:", err));
                }
                if (getActiveLayerCount("screen") > 0 && screenPub?.track && !screenCompositorDriverRef.current) {
                    await activateScreenCompositor(screenPub).catch((err) => console.error("[Video] compositor re-attach failed for screen:", err));
                }
            }
        };
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => document.removeEventListener("visibilitychange", onVisibilityChange);
    }, [localParticipant, activateCameraCompositor, deactivateCameraCompositor, activateScreenCompositor, deactivateScreenCompositor]);

    // #1 background blur / #1b custom background image - both
    // track.setProcessor()-based (like Krisp); see toggleBlur/
    // setBackgroundImage below for why neither can just be another
    // compositor layer. Mutually exclusive: picking one clears the other,
    // matching @livekit/track-processors' own BackgroundProcessor, which
    // only ever runs one mode ('background-blur' | 'virtual-background') at
    // a time. The compositor above (watermark/PiP/captions) stacks on TOP of
    // whatever this produces via its own bypass, so switching background
    // while a compositor layer is active must re-source the running driver
    // from the freshly-processed track - see startCompositorDriver's `restart`.
    const applyBackgroundProcessor = useCallback(async (
        opts: { mode: "background-blur"; blurRadius: number } | { mode: "virtual-background"; imagePath: string } | { mode: "disabled" },
    ): Promise<boolean> => {
        const pub = localParticipant.getTrackPublication(Track.Source.Camera);
        if (!pub?.track) return false;
        try {
            if (opts.mode === "disabled") {
                await pub.track.stopProcessor();
            } else {
                const { BackgroundProcessor } = await import("@livekit/track-processors");
                await pub.track.setProcessor(BackgroundProcessor(opts) as any);
            }
        } catch (err) {
            console.error("[Video] background processor failed to apply:", err);
            return false;
        }
        // setProcessor()/stopProcessor() above each call their own
        // sender.replaceTrack() internally (confirmed in livekit-client's
        // source) - that clobbers whatever the compositor's bypass had
        // previously placed on the sender. Re-sourcing the driver alone
        // (restart) only changes what it draws FROM; its output must be
        // explicitly put back on the sender too, or the compositor's layers
        // (watermark/PiP/captions) silently vanish from what's actually
        // published/recorded the instant background is switched either way.
        const freshTrack = pub.track.mediaStreamTrack;
        setCameraSourceTrack(freshTrack ?? null);
        if (cameraCompositorDriverRef.current && freshTrack) {
            await cameraCompositorDriverRef.current.restart(freshTrack);
            await pub.track.sender?.replaceTrack(cameraCompositorDriverRef.current.outputTrack);
            syncLocalPreviewElements(pub, cameraCompositorDriverRef.current.outputTrack);
        }
        return true;
    }, [localParticipant]);

    const toggleBlur = useCallback(async () => {
        const turningOn = !blurOn;
        const ok = await applyBackgroundProcessor(
            turningOn ? { mode: "background-blur", blurRadius: 10 } : { mode: "disabled" },
        );
        if (!ok) return;
        setBlurOn(turningOn);
        if (turningOn) setBgImagePath(null);
    }, [blurOn, applyBackgroundProcessor]);

    // #1b custom background image - mutually exclusive with blur (see state
    // comment above). Selecting the same image again turns it off (back to
    // no processor), matching the blur button's own toggle behavior.
    const setBackgroundImage = useCallback(async (path: string) => {
        const turningOff = bgImagePath === path;
        const ok = await applyBackgroundProcessor(
            turningOff ? { mode: "disabled" } : { mode: "virtual-background", imagePath: path },
        );
        if (!ok) return;
        setBgImagePath(turningOff ? null : path);
        if (!turningOff) setBlurOn(false);
    }, [bgImagePath, applyBackgroundProcessor]);

    const toggleEffect = useCallback(
        (key: "watermark" | "pip" | "captions") => {
            setEffectsState((prev) => {
                const next = { ...prev, [key]: !prev[key] };
                if (key === "watermark") {
                    if (next.watermark) {
                        registerLayer("camera", "watermark", { zIndex: 10, draw: watermarkDraw });
                        registerLayer("screen", "watermark", { zIndex: 10, draw: watermarkDraw });
                    } else {
                        unregisterLayer("camera", "watermark");
                        unregisterLayer("screen", "watermark");
                    }
                }
                if (key === "pip") {
                    if (next.pip) {
                        registerLayer("screen", "pip", { zIndex: 20, draw: pipDraw });
                    } else {
                        unregisterLayer("screen", "pip");
                    }
                }
                if (key === "captions") {
                    if (next.captions) {
                        registerLayer("camera", "captions", { zIndex: 30, draw: captionsDraw });
                        registerLayer("screen", "captions", { zIndex: 30, draw: captionsDraw });
                        const SR =
                            (window as any).SpeechRecognition ||
                            (window as any).webkitSpeechRecognition;
                        if (SR && !captionsProducerRef.current) {
                            let stopped = false;
                            const recog = new SR();
                            recog.continuous = true;
                            recog.interimResults = true;
                            recog.lang = "en-US";
                            recog.onresult = (e: any) => {
                                let text = "";
                                for (let i = e.resultIndex; i < e.results.length; i++) {
                                    text += e.results[i][0].transcript;
                                }
                                captionTextRef.current = text.slice(-120);
                            };
                            recog.onerror = (e: any) => {
                                console.error("[Captions] SpeechRecognition error:", e.error);
                            };
                            // Browser SR sessions end on their own periodically even
                            // mid-speech (not an error) - auto-restart unless we're
                            // the ones who called stop().
                            recog.onend = () => {
                                if (!stopped) {
                                    try {
                                        recog.start();
                                    } catch {}
                                }
                            };
                            try {
                                recog.start();
                            } catch (err) {
                                console.error("[Captions] failed to start SpeechRecognition:", err);
                            }
                            captionsProducerRef.current = {
                                stop: () => {
                                    stopped = true;
                                    captionTextRef.current = "";
                                    try {
                                        recog.stop();
                                    } catch {}
                                },
                            };
                        }
                    } else {
                        unregisterLayer("camera", "captions");
                        unregisterLayer("screen", "captions");
                        captionsProducerRef.current?.stop();
                        captionsProducerRef.current = null;
                    }
                }
                return next;
            });
        },
        [watermarkDraw, pipDraw, captionsDraw],
    );

    // Backstop: clear every registered layer + stop the captions producer on
    // unmount, same reasoning as the mic-graph teardown effect below - a
    // toggle left on shouldn't leak a draw loop or an open mic (SpeechRecognition
    // also captures audio) past the component's own lifetime.
    useEffect(() => {
        return () => {
            unregisterLayer("camera", "watermark");
            unregisterLayer("screen", "watermark");
            unregisterLayer("screen", "pip");
            unregisterLayer("camera", "captions");
            unregisterLayer("screen", "captions");
            captionsProducerRef.current?.stop();
            captionsProducerRef.current = null;
            cameraCompositorDriverRef.current?.stop();
            cameraCompositorDriverRef.current = null;
            screenCompositorDriverRef.current?.stop();
            screenCompositorDriverRef.current = null;
        };
    }, []);

    // Feeds every local + remote track into the client recorder's queue as it
    // becomes available/goes away - mirrors the webhook's track_published/
    // track_unpublished handling in LiveKit mode, just driven by the room's
    // own client-side events instead of a server webhook.
    useEffect(() => {
        if (recordingMode !== "client") return;

        const sourceToTrackType = (source: Track.Source): ClientTrackType | null => {
            if (source === Track.Source.Camera) return "camera";
            if (source === Track.Source.Microphone) return "microphone";
            if (source === Track.Source.ScreenShare) return "screen";
            if (source === Track.Source.ScreenShareAudio) return "screen_audio";
            return null;
        };

        const handleSubscribed = (track: any, _pub: any, participant: any) => {
            const trackType = sourceToTrackType(track.source);
            if (!trackType || !track.mediaStreamTrack) return;
            clientRecorderRef.current?.enqueue(participant.identity, trackType, () => track.mediaStreamTrack);
        };
        const handleUnsubscribed = (track: any, _pub: any, participant: any) => {
            const trackType = sourceToTrackType(track.source);
            if (!trackType) return;
            clientRecorderRef.current?.trackEnded(participant.identity, trackType);
        };
        const handleLocalPublished = (pub: any) => {
            const trackType = sourceToTrackType(pub.track?.source);
            if (!trackType || !pub.track?.mediaStreamTrack) return;
            clientRecorderRef.current?.enqueue(
                localParticipant.identity,
                trackType,
                buildLocalGetTrack(trackType, pub),
            );
        };
        const handleLocalUnpublished = (pub: any) => {
            const trackType = sourceToTrackType(pub.track?.source);
            if (!trackType) return;
            if (trackType === "microphone") {
                micGraphHandleRef.current?.destroy();
                micGraphHandleRef.current = null;
                micGraphOutputTrackRef.current = null;
            }
            clientRecorderRef.current?.trackEnded(localParticipant.identity, trackType);
        };

        room.on(RoomEvent.TrackSubscribed, handleSubscribed);
        room.on(RoomEvent.TrackUnsubscribed, handleUnsubscribed);
        room.on(RoomEvent.LocalTrackPublished, handleLocalPublished);
        room.on(RoomEvent.LocalTrackUnpublished, handleLocalUnpublished);
        return () => {
            room.off(RoomEvent.TrackSubscribed, handleSubscribed);
            room.off(RoomEvent.TrackUnsubscribed, handleUnsubscribed);
            room.off(RoomEvent.LocalTrackPublished, handleLocalPublished);
            room.off(RoomEvent.LocalTrackUnpublished, handleLocalUnpublished);
        };
    }, [recordingMode, room, localParticipant]);

    // Not per-participant - economy mode records at most one combined
    // screenshare+audio job at a time. If two participants somehow share
    // screen simultaneously, the first one active wins (enqueue's own
    // identity+trackType dedup); the second is simply not recorded until the
    // first ends. Accepted simplification for v1 - the overwhelmingly common
    // case is a single teacher screenshare.
    const ECONOMY_JOB_IDENTITY = "class-recording";

    useEffect(() => {
        if (recordingMode !== "economy") return;

        const sourceKind = (source: Track.Source | undefined): "mic" | "screen" | null => {
            if (source === Track.Source.Microphone) return "mic";
            if (source === Track.Source.ScreenShare) return "screen";
            return null;
        };

        const handleSubscribed = (track: any, _pub: any, participant: any) => {
            const kind = sourceKind(track.source);
            if (!kind || !track.mediaStreamTrack) return;
            if (kind === "mic") {
                economyMixerRef.current?.addSource(participant.identity, track.mediaStreamTrack);
            } else {
                clientRecorderRef.current?.enqueue(
                    ECONOMY_JOB_IDENTITY,
                    "economy",
                    () => track.mediaStreamTrack,
                    () => economyMixerRef.current?.outputTrack,
                );
            }
        };
        const handleUnsubscribed = (track: any, _pub: any, participant: any) => {
            const kind = sourceKind(track.source);
            if (!kind) return;
            if (kind === "mic") {
                economyMixerRef.current?.removeSource(participant.identity);
            } else {
                clientRecorderRef.current?.trackEnded(ECONOMY_JOB_IDENTITY, "economy");
            }
        };
        const handleLocalPublished = (pub: any) => {
            const kind = sourceKind(pub.track?.source);
            if (!kind || !pub.track?.mediaStreamTrack) return;
            if (kind === "mic") {
                economyMixerRef.current?.addSource(
                    localParticipant.identity,
                    micGraphOutputTrackRef.current ?? pub.track.mediaStreamTrack,
                );
            } else {
                clientRecorderRef.current?.enqueue(
                    ECONOMY_JOB_IDENTITY,
                    "economy",
                    buildLocalGetTrack("screen", pub),
                    () => economyMixerRef.current?.outputTrack,
                );
            }
        };
        const handleLocalUnpublished = (pub: any) => {
            const kind = sourceKind(pub.track?.source);
            if (!kind) return;
            if (kind === "mic") {
                economyMixerRef.current?.removeSource(localParticipant.identity);
            } else {
                clientRecorderRef.current?.trackEnded(ECONOMY_JOB_IDENTITY, "economy");
            }
        };

        room.on(RoomEvent.TrackSubscribed, handleSubscribed);
        room.on(RoomEvent.TrackUnsubscribed, handleUnsubscribed);
        room.on(RoomEvent.LocalTrackPublished, handleLocalPublished);
        room.on(RoomEvent.LocalTrackUnpublished, handleLocalUnpublished);
        return () => {
            room.off(RoomEvent.TrackSubscribed, handleSubscribed);
            room.off(RoomEvent.TrackUnsubscribed, handleUnsubscribed);
            room.off(RoomEvent.LocalTrackPublished, handleLocalPublished);
            room.off(RoomEvent.LocalTrackUnpublished, handleLocalUnpublished);
        };
    }, [recordingMode, room, localParticipant, buildLocalGetTrack]);

    // Reconnecting indicator - until now the teacher got zero feedback that
    // LiveKit was mid-reconnect after a network blip (only RoomEvent.Connected
    // was ever wired). Pure event listener, no polling, no new deps. The
    // client-recording pipeline itself doesn't need to react to this - it
    // captures local MediaStreamTracks directly, not the RTP session, so a
    // signal reconnect doesn't interrupt an in-progress recording job.
    useEffect(() => {
        const RECONNECT_NOTIF_ID = "classroom-reconnecting";
        const handleReconnecting = () => {
            reportDiagnostic("ROOM_RECONNECTING", "warning", "LiveKit room reconnecting", undefined, localParticipant.identity);
            notifications.show({
                id: RECONNECT_NOTIF_ID,
                loading: true,
                title: "Reconnecting…",
                message: "Trying to restore your connection.",
                autoClose: false,
            });
        };
        const handleReconnected = () => {
            reportDiagnostic("ROOM_RECONNECTED", "info", "LiveKit room reconnected", undefined, localParticipant.identity);
            notifications.update({
                id: RECONNECT_NOTIF_ID,
                loading: false,
                color: "teal",
                title: "Reconnected",
                message: "Connection restored.",
                autoClose: 3000,
            });
            broadcastFullSync();
        };
        room.on(RoomEvent.Reconnecting, handleReconnecting);
        room.on(RoomEvent.SignalReconnecting, handleReconnecting);
        room.on(RoomEvent.Reconnected, handleReconnected);
        return () => {
            room.off(RoomEvent.Reconnecting, handleReconnecting);
            room.off(RoomEvent.SignalReconnecting, handleReconnecting);
            room.off(RoomEvent.Reconnected, handleReconnected);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [room, broadcastFullSync]);

    // Diagnostic-only listeners - a remote participant's track going silent
    // (muted, subscription failure) or the room dropping entirely is exactly
    // the "video/audio loss" class of incident that used to require manually
    // reconstructing what happened from CloudWatch/LiveKit webhooks after the
    // fact. No UI here, purely reported for later diagnosis.
    useEffect(() => {
        const handleTrackMuted = (pub: any, participant: any) => {
            if (participant.identity === localParticipant.identity) return;
            reportDiagnostic("TRACK_MUTED", "warning", `${pub.source} muted`, { source: pub.source }, participant.identity);
        };
        const handleTrackUnmuted = (pub: any, participant: any) => {
            if (participant.identity === localParticipant.identity) return;
            reportDiagnostic("TRACK_UNMUTED", "info", `${pub.source} unmuted`, { source: pub.source }, participant.identity);
        };
        const handleSubscriptionFailed = (trackSid: string, participant: any) => {
            reportDiagnostic("TRACK_SUBSCRIPTION_FAILED", "error", `Failed to subscribe to track ${trackSid}`, { trackSid }, participant.identity);
        };
        const handleDisconnected = (reason: any) => {
            reportDiagnostic("ROOM_DISCONNECTED", "error", "LiveKit room disconnected", { reason }, localParticipant.identity);
        };
        room.on(RoomEvent.TrackMuted, handleTrackMuted);
        room.on(RoomEvent.TrackUnmuted, handleTrackUnmuted);
        room.on(RoomEvent.TrackSubscriptionFailed, handleSubscriptionFailed);
        room.on(RoomEvent.Disconnected, handleDisconnected);
        return () => {
            room.off(RoomEvent.TrackMuted, handleTrackMuted);
            room.off(RoomEvent.TrackUnmuted, handleTrackUnmuted);
            room.off(RoomEvent.TrackSubscriptionFailed, handleSubscriptionFailed);
            room.off(RoomEvent.Disconnected, handleDisconnected);
        };
    }, [room]);

    // Audio/video can degrade (choppy, cutting in and out) well before
    // LiveKit ever fires Reconnecting/Disconnected - ConnectionQuality is
    // LiveKit's own per-participant signal for exactly that "still
    // connected but the media is bad" state, which none of the listeners
    // above catch. Only report on a genuine Poor/Lost <-> Good/Excellent
    // transition, not every re-emit at the same quality, so a
    // continuously-poor connection doesn't spam one row per tick.
    useEffect(() => {
        const handleQualityChanged = (quality: ConnectionQuality, participant: any) => {
            const identity = participant?.identity ?? localParticipant.identity;
            const prev = qualityRef.current.get(identity);
            qualityRef.current.set(identity, quality);
            const isDegraded = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
            const wasDegraded = prev === ConnectionQuality.Poor || prev === ConnectionQuality.Lost;
            if (isDegraded && !wasDegraded) {
                reportDiagnostic("CONNECTION_QUALITY_POOR", "warning", `Connection quality degraded to ${quality}`, { quality }, identity);
                clientRecorderRef.current?.setSaveMode(identity, true);
            } else if (!isDegraded && wasDegraded) {
                reportDiagnostic("CONNECTION_QUALITY_RECOVERED", "info", `Connection quality recovered to ${quality}`, { quality }, identity);
                clientRecorderRef.current?.setSaveMode(identity, false);
            }
        };
        room.on(RoomEvent.ConnectionQualityChanged, handleQualityChanged);
        return () => {
            room.off(RoomEvent.ConnectionQualityChanged, handleQualityChanged);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [room]);

    // Weak-network banner - navigator.connection is Chrome/Edge-desktop and
    // Chrome-Android only (feature-detected below; silently absent on every
    // iOS Safari and Firefox session, including on mobile). Fires at most
    // once per weak/recovered transition, not on every 'change' event.
    useEffect(() => {
        if (typeof navigator === "undefined" || !("connection" in navigator)) return;
        const conn = (navigator as any).connection;
        if (!conn) return;
        const WEAK_EFFECTIVE_TYPES = new Set(["slow-2g", "2g"]);
        let currentlyWeak = false;
        const check = () => {
            const weak =
                WEAK_EFFECTIVE_TYPES.has(conn.effectiveType) ||
                (typeof conn.downlink === "number" && conn.downlink < 0.5);
            if (weak && !currentlyWeak) {
                currentlyWeak = true;
                notifications.show({
                    id: "classroom-weak-network",
                    color: "orange",
                    title: "Weak network",
                    message: "Your connection looks unstable - video/audio quality may drop.",
                    autoClose: 6000,
                });
            } else if (!weak) {
                currentlyWeak = false;
            }
        };
        check();
        conn.addEventListener("change", check);
        return () => conn.removeEventListener("change", check);
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isFullscreen) {
                setIsFullscreen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isFullscreen]);

    // Toggling fullscreen swaps the whiteboard pane's container dimensions
    // via a CSS class, not a remount - Excalidraw keeps the same
    // scrollX/scrollY (scene coordinates), so previously-drawn elements can
    // end up outside the new, differently-sized viewport and look like they
    // vanished. Re-fit the camera to the actual content once the CSS
    // transition/resize has settled.
    useEffect(() => {
        if (!excalidrawAPI) return;
        const id = setTimeout(() => {
            const elements = excalidrawAPI.getSceneElements();
            if (elements.length > 0) {
                excalidrawAPI.scrollToContent(elements, { fitToContent: true, animate: false });
            }
        }, 120);
        return () => clearTimeout(id);
    }, [isFullscreen, excalidrawAPI]);

    const wsRef = useRef<WebSocket | null>(null);
    // Persisted (relay/DB) whiteboard writes are throttled - Excalidraw's
    // onChange fires on every pointer-move during a drag/pan/zoom gesture,
    // and each one becoming its own whiteboard_events row would flood the DB
    // and the recording replay timeline with near-duplicate frames. The live
    // LiveKit peer broadcast below stays unthrottled so students still see
    // motion smoothly; only the write-to-history path is rate-limited.
    const lastRelaySentAtRef = useRef(0);
    const RELAY_THROTTLE_MS = 150;
    // How often the persistence channel writes a full-scene keyframe instead
    // of a diff - bounds how many diff rows replay/history reconstruction
    // ever needs to walk from the nearest keyframe to reach any given point,
    // and gives late-joiner/reconnect catch-up a recent complete state to
    // start from even if some diff in between was somehow lost.
    const RELAY_KEYFRAME_INTERVAL_MS = 90_000;
    // Live LiveKit-peer sync throttle - well under human-perceptible lag, but
    // caps how often a reliable data-channel message goes out during a fast
    // continuous stroke, which is what was building up backpressure/delay.
    const LIVE_THROTTLE_MS = 60;
    // Self-heals any drift from a rare dropped/oversized live message (e.g. a
    // student who missed a diff) without waiting for the teacher to touch the
    // board again - worst case, a viewer is at most this far behind.
    const LIVE_RESYNC_INTERVAL_MS = 8000;

    const [roomSid, setRoomSid] = useState<string | null>(null);

    // Pre-join handler - enables mic/cam (per the user's PreJoinScreen choice) once
    // the room is connected, replacing the old "always auto-enable" effect.
    const handleJoin = useCallback(
        async ({
            micEnabled,
            camEnabled,
        }: {
            micEnabled: boolean;
            camEnabled: boolean;
        }) => {
            setJoined(true);
            const enable = async () => {
                if (micEnabled) {
                    try {
                        await localParticipant.setMicrophoneEnabled(true, {
                            echoCancellation: true,
                            noiseSuppression: true,
                            autoGainControl: true,
                        });
                        setQueuedTrackTypes((prev) =>
                            prev.includes("microphone")
                                ? prev
                                : [...prev, "microphone"],
                        );
                        // Krisp is on top of the browser's own noiseSuppression above -
                        // this is the actual AI noise-removal model (WASM, runs
                        // client-side, no LiveKit Cloud billing tied to it - that's
                        // only for the separate Agents-pipeline "voice isolation"
                        // feature we don't use). Best-effort: unsupported browsers
                        // (Safari <17.4) just keep the plain noiseSuppression above.
                        //
                        // Captured BEFORE setProcessor() runs - this is the raw,
                        // pre-Krisp device track, cloned once by createMicAudioGraph
                        // for the mute-immune monitoring tap (see that module's own
                        // comment for why: LiveKit's setTrackMuted() only ever flips
                        // .enabled on THIS raw track object, not on a clone taken from
                        // it beforehand, which is exactly what lets the mute-nudge
                        // feature keep detecting real speech while officially muted).
                        const micPub = localParticipant.getTrackPublication(
                            Track.Source.Microphone,
                        );
                        const rawMicTrack = micPub?.track?.mediaStreamTrack;
                        try {
                            const { KrispNoiseFilter, isKrispNoiseFilterSupported } =
                                await import("@livekit/krisp-noise-filter");
                            if (isKrispNoiseFilterSupported()) {
                                if (micPub?.track) {
                                    // krisp-noise-filter's TrackProcessor type predates
                                    // livekit-client 2.19's optional audioContext field -
                                    // version-skew type mismatch only, not a real bug.
                                    await micPub.track.setProcessor(
                                        KrispNoiseFilter() as Parameters<
                                            typeof micPub.track.setProcessor
                                        >[0],
                                    );
                                }
                            }
                        } catch (err) {
                            console.error(
                                "[Audio] Krisp noise filter failed to attach:",
                                err,
                            );
                        }

                        // Loudness normalization + voice-activity gate, bolted on
                        // AFTER Krisp's setProcessor() slot rather than competing
                        // with it - see micAudioGraph.ts's own module comment for
                        // the full chain and the mute-compatibility analysis (bypasses
                        // setProcessor via sender.replaceTrack(), the same internal
                        // call setProcessor itself makes, so it doesn't fight
                        // LiveKit's own mute mechanism). Best-effort: falls back to
                        // whatever Krisp (or the raw track) already published if Web
                        // Audio isn't available or setup fails for any reason.
                        try {
                            if (micPub?.track && rawMicTrack) {
                                // Read fresh, now that Krisp's try/catch above has
                                // settled - reflects processedTrack if Krisp attached,
                                // or falls back to the raw track otherwise.
                                const publishedInputTrack =
                                    micPub.track.mediaStreamTrack;
                                const handle = createMicAudioGraph({
                                    publishedInputTrack,
                                    rawTrackForMonitoring: rawMicTrack,
                                });
                                if (handle) {
                                    await micPub.track.sender?.replaceTrack(
                                        handle.outputTrack,
                                    );
                                    micGraphHandleRef.current = handle;
                                    micGraphOutputTrackRef.current =
                                        handle.outputTrack;
                                }
                            }
                        } catch (err) {
                            console.error(
                                "[Audio] Mic audio graph failed to attach:",
                                err,
                            );
                        }
                    } catch (err) {
                        console.error(
                            "[Audio Error] Failed to publish teacher microphone:",
                            err,
                        );
                    }
                }
                if (camEnabled) {
                    try {
                        await localParticipant.setCameraEnabled(true);
                        setQueuedTrackTypes((prev) =>
                            prev.includes("camera")
                                ? prev
                                : [...prev, "camera"],
                        );
                        // One-time driver hint so the webcam keeps re-metering
                        // exposure/white-balance through the class instead of
                        // locking onto whatever the room looked like at join -
                        // best-effort: mostly a Chrome-desktop capability, no-ops
                        // silently everywhere else (notably iOS Safari).
                        try {
                            const camTrack = localParticipant.getTrackPublication(
                                Track.Source.Camera,
                            )?.track?.mediaStreamTrack;
                            const supported =
                                camTrack &&
                                "getCapabilities" in camTrack &&
                                (camTrack.getCapabilities?.() as any);
                            const advanced: MediaTrackConstraintSet[] = [];
                            if (supported?.exposureMode?.includes?.("continuous")) {
                                advanced.push({ exposureMode: "continuous" } as MediaTrackConstraintSet);
                            }
                            if (supported?.whiteBalanceMode?.includes?.("continuous")) {
                                advanced.push({ whiteBalanceMode: "continuous" } as MediaTrackConstraintSet);
                            }
                            if (camTrack && advanced.length > 0) {
                                await camTrack.applyConstraints({ advanced });
                            }
                        } catch (err) {
                            console.error(
                                "[Video] Auto exposure/white-balance hint failed to apply:",
                                err,
                            );
                        }
                    } catch (err) {
                        console.error(
                            "[Video Error] Failed to publish teacher camera:",
                            err,
                        );
                    }
                }
            };
            if (room.state === "connected" || (room.state as any) === 2) {
                await enable();
            } else {
                room.once(RoomEvent.Connected, enable);
            }
        },
        [room, localParticipant],
    );

    // Fetch existing recording incidents for this class (e.g. from a previous session)
    useEffect(() => {
        const fetchIncidents = async () => {
            try {
                const res = await fetch(
                    `${getApiBaseUrl()}/api/recording-incidents/${classId}`,
                    { headers: { Authorization: `Bearer ${session?.access_token}` } },
                );
                const data = await res.json();
                if (data.incidents) {
                    setIncidents(
                        data.incidents.map((i: any) => i.participantIdentity),
                    );
                }
            } catch {}
        };
        fetchIncidents();
    }, [classId, session]);

    // Graceful exit: turn off local tracks, wait for recording-service to confirm
    // they've been saved (or a countdown timeout), then actually disconnect.
    const startGracefulExit = useCallback(
        async (classEnding = false) => {
            // See gracefulExitInFlightRef's own comment above - a second call
            // while one's already running (End Session button + its own
            // class_ending broadcast echo) must be a hard no-op, not just
            // rely on finalizeAll()'s per-job guard, which resolves the
            // second call instantly and disconnects early.
            if (gracefulExitInFlightRef.current) return;
            gracefulExitInFlightRef.current = true;
            // Client-mode (and economy-mode) recording: this tab is the only
            // thing capturing/uploading anyone's media, so both Leave and End
            // Class must block until every job this session ever claimed a
            // slot for has actually finished uploading - there is no
            // server-side egress to fall back on. Entirely separate flow from
            // the LiveKit-mode logic below (which stays byte-for-byte
            // unchanged).
            if (recordingMode === "client" || recordingMode === "economy") {
                setIsClassEnding(classEnding);
                setExitState("LEAVING");
                const recorder = clientRecorderRef.current;
                if (!recorder || recorder.isSettled()) {
                    setExitState("CONFIRMED");
                    setTimeout(() => room.disconnect(), 300);
                    return;
                }
                const neverStarted = await recorder.finalizeAll();
                // Tracks that never even claimed a slot (device at capacity,
                // class ended before their turn) have zero footage - report
                // the same way a mid-upload crash would, so the REC page shows
                // a placeholder instead of silently omitting them.
                for (const t of neverStarted) {
                    fetch(`${getApiBaseUrl()}/api/recording-incident`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            classId,
                            participantIdentity: t.identity,
                            incidentType: "CLIENT_RECORDING_LOST",
                            metadata: { trackType: t.trackType, reason: "never_started_class_ended" },
                        }),
                    }).catch(() => {});
                }
                setExitState("CONFIRMED");
                setTimeout(() => room.disconnect(), 800);
                return;
            }

            setIsClassEnding(classEnding);
            setExitState("LEAVING");
            setCountdown(EXIT_TIMEOUT_SEC);
            const activeTracks: string[] = [];
            if (localParticipant.isMicrophoneEnabled)
                activeTracks.push("microphone");
            if (localParticipant.isCameraEnabled)
                activeTracks.push("camera");
            setPendingTracks(activeTracks);
            // Proactively cancel any of this participant's still-queued (never-started)
            // recording jobs right now, not just on the eventual participant_left
            // webhook. EGRESS_LIMIT is often smaller than the tracks a class needs, so
            // a track can sit queued the whole class and never get a turn - if we only
            // cancelled on actual disconnect, pendingTracks would wait the full
            // EXIT_TIMEOUT_SEC for a track that could never confirm, even though other
            // tracks confirm quickly. Cancelling here means only tracks that were
            // genuinely recording are left to wait on.
            try {
                const apiBase = getApiBaseUrl();
                fetch(`${apiBase}/api/cancel-participant-queue`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${session?.access_token}`,
                    },
                    body: JSON.stringify({
                        room: classId,
                        identity: localParticipant.identity,
                    }),
                }).catch(() => {});
            } catch {}
            // Explicitly unpublish rather than mute: LiveKit's setCameraEnabled(false)/
            // setMicrophoneEnabled(false) only mute an already-published camera/mic
            // track (same track SID stays published) - TrackEgress keeps recording
            // straight through a mute and only actually stops on unpublish/disconnect,
            // so muting here would mean recording_confirmed/all_tracks_confirmed could
            // never arrive before the timeout. Unpublishing forces the egress to end
            // promptly so the "saved" confirmation is actually reachable.
            const camPub = localParticipant.getTrackPublication(
                Track.Source.Camera,
            );
            if (camPub?.track) {
                try {
                    await localParticipant.unpublishTrack(camPub.track, true);
                } catch {}
            }
            const micPub = localParticipant.getTrackPublication(
                Track.Source.Microphone,
            );
            if (micPub?.track) {
                try {
                    await localParticipant.unpublishTrack(micPub.track, true);
                } catch {}
            }
            // Recording was never turned on this session - there's no egress to
            // confirm, so don't hold the teacher on an all_tracks_confirmed that
            // will never come; disconnect right away.
            if (!recordingActiveRef.current) {
                setPendingTracks([]);
                setExitState("CONFIRMED");
                setTimeout(() => room.disconnect(), 300);
                return;
            }
            // Countdown is purely informational (sets expectations for how long
            // saving usually takes) - it no longer force-disconnects at zero.
            // Recording must actually be confirmed saved (all_tracks_confirmed)
            // before this participant is allowed to leave; the only way out before
            // that is closing the tab outright, which the beforeunload handler
            // below reports as an accidental/unclean exit.
            if (countdownRef.current) clearInterval(countdownRef.current);
            countdownRef.current = setInterval(() => {
                setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
            }, 1000);
        },
        [localParticipant, room, recordingMode, classId],
    );

    const handleRecordingEvent = useCallback(
        (msg: any) => {
            // Any recording lifecycle event means recording is genuinely on for
            // this session - gate Leave/End and the "Recording" badge off this.
            if (
                msg.event === "recording_started" ||
                msg.event === "recording_confirmed" ||
                msg.event === "all_tracks_confirmed"
            ) {
                setRecordingActive(true);
            }
            if (
                msg.event === "all_tracks_confirmed" &&
                msg.identity === localParticipant.identity
            ) {
                if (countdownRef.current) clearInterval(countdownRef.current);
                setExitState("CONFIRMED");
                setTimeout(() => room.disconnect(), 1500);
            }
            if (
                msg.event === "recording_confirmed" &&
                msg.identity === localParticipant.identity
            ) {
                setPendingTracks((prev) =>
                    prev.filter((t) => t !== msg.trackType),
                );
            }
            if (
                msg.event === "recording_started" &&
                msg.identity === localParticipant.identity
            ) {
                setQueuedTrackTypes((prev) =>
                    prev.filter((t) => t !== msg.trackType),
                );
            }
            if (msg.event === "recording_incident") {
                setIncidents((prev) =>
                    prev.includes(msg.identity)
                        ? prev
                        : [...prev, msg.identity],
                );
            }
            // An admin can terminate this class out from under the teacher - this
            // is the only class_ending consumer that used to be missing (student
            // already handled it); the teacher needs the same graceful-exit +
            // attribution notice, not just to be silently kicked when the room
            // gets force-deleted a few seconds later.
            if (msg.event === "class_ending") {
                setEndedByAdmin(msg.reason === "admin_terminated");
                startGracefulExit(true);
            }
        },
        [localParticipant.identity, room, startGracefulExit],
    );

    // Safety net for the "recording_started" WS message above: Redis pub/sub is
    // fire-and-forget with no replay, so a message published during a brief WS
    // disconnect/reconnect (or any transient drop) is gone forever, leaving
    // queuedTrackTypes - and therefore this Record button and the Leave/End
    // gate - stuck indefinitely even though the track is genuinely recording.
    // Poll the recording-service's own ground truth and reconcile locally
    // whenever we still think something is queued.
    useEffect(() => {
        if (!recordingActive || queuedTrackTypes.length === 0) return;
        let cancelled = false;
        const reconcile = async () => {
            try {
                const res = await fetch(
                    `${getApiBaseUrl()}/api/active-recordings`,
                    { headers: { Authorization: `Bearer ${session?.access_token}` } },
                );
                const data = await res.json();
                if (cancelled || !data?.activeEgresses) return;
                const activeTypesForMe = new Set(
                    Object.values(data.activeEgresses as Record<string, any>)
                        .filter(
                            (e: any) =>
                                e.room === classId &&
                                e.identity === localParticipant.identity,
                        )
                        .map((e: any) => e.trackType),
                );
                if (activeTypesForMe.size > 0) {
                    setQueuedTrackTypes((prev) =>
                        prev.filter((t) => !activeTypesForMe.has(t)),
                    );
                }
            } catch {}
        };
        const interval = setInterval(reconcile, 4000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [recordingActive, queuedTrackTypes.length, classId, localParticipant.identity, session]);

    // Log an unclean exit (tab close/crash) if the user leaves without going
    // through the graceful-exit flow.
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (exitState === "LEAVING") return;
            navigator.sendBeacon(
                `${getApiBaseUrl()}/api/recording-incident`,
                JSON.stringify({
                    classId,
                    participantIdentity: localParticipant.identity,
                    incidentType: "UNCLEAN_EXIT",
                    metadata: {
                        userAgent: navigator.userAgent,
                        timestamp: Date.now(),
                        micEnabled: localParticipant.isMicrophoneEnabled,
                        camEnabled: localParticipant.isCameraEnabled,
                    },
                }),
            );
            // Client-mode (and economy-mode): this tab going away mid-upload
            // doesn't just lose the teacher's own track like the UNCLEAN_EXIT
            // above - nothing else was ever going to capture/upload anyone
            // else's media either, so every job that hadn't reached /complete
            // yet is genuinely gone. sendBeacon (not fetch) since the page is
            // tearing down; best-effort like every other beforeunload report
            // - the dead-class watchdog sweep is the real backstop if this
            // doesn't land.
            if (recordingMode === "client" || recordingMode === "economy") {
                const unfinished = clientRecorderRef.current?.getUnfinishedForBeacon() ?? [];
                for (const t of unfinished) {
                    navigator.sendBeacon(
                        `${getApiBaseUrl()}/api/recording-incident`,
                        JSON.stringify({
                            classId,
                            participantIdentity: t.identity,
                            incidentType: "CLIENT_RECORDING_LOST",
                            metadata: { trackType: t.trackType, reason: "teacher_tab_closed" },
                        }),
                    );
                }
            }
            e.preventDefault();
            e.returnValue = "";
        };
        if (joined) {
            window.addEventListener("beforeunload", handleBeforeUnload);
            return () =>
                window.removeEventListener("beforeunload", handleBeforeUnload);
        }
    }, [joined, classId, localParticipant, exitState, recordingMode]);

    useEffect(() => {
        const fetchSid = async () => {
            try {
                const sid =
                    typeof room.getSid === "function"
                        ? await room.getSid()
                        : (room as any).sid;
                if (sid) {
                    setRoomSid(sid);
                }
            } catch (err) {
                console.error("Failed to get room SID:", err);
            }
        };

        if (room.state === "connected" || (room.state as any) === 2) {
            fetchSid();
        } else {
            const handleConnected = () => {
                fetchSid();
            };
            room.on(RoomEvent.Connected, handleConnected);
            return () => {
                room.off(RoomEvent.Connected, handleConnected);
            };
        }
    }, [room, room.state]);

    const { colorScheme } = useMantineColorScheme();
    const notifications = useNotifications();
    // Hides the People/Chat/Polls sidebar entirely, giving the whiteboard the
    // full width - toggled from a button in the whiteboard header now (see
    // "Minimize panel"/"Show panel" below).
    const [isMaximized, setIsMaximized] = useState(false);
    // Draggable width for the same sidebar, independent of the hide toggle
    // above - a teacher drawing on a wide monitor wants the panel narrower
    // than the fixed 380px this used to be locked to, without losing it
    // entirely the way isMaximized does.
    const [sidebarWidth, setSidebarWidth] = useState(320);
    const sidebarResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
    const handleSidebarResizeStart = useCallback((e: React.PointerEvent) => {
        e.preventDefault();
        sidebarResizeRef.current = { startX: e.clientX, startWidth: sidebarWidth };
        const onMove = (ev: PointerEvent) => {
            if (!sidebarResizeRef.current) return;
            const delta = sidebarResizeRef.current.startX - ev.clientX;
            const raw = sidebarResizeRef.current.startWidth + delta;
            // Dragged well past the usable minimum -- snap the panel closed
            // instead of leaving it clamped at an unusably thin sliver.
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

    const [boardEnabled, setBoardEnabled] = useState(true);
    // Which pane is primary while a screen share is live - the teacher can
    // flip between the whiteboard and the shared screen without stopping the
    // share itself. Broadcast to students (VIEW_MODE, below) so their view
    // always mirrors the teacher's current choice instead of each student
    // guessing independently from track presence alone.
    const [teacherView, setTeacherView] = useState<"WHITEBOARD" | "SCREENSHARE">("WHITEBOARD");
    const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<"people" | "chat" | "polls">("people");

    const [unreadCount, setUnreadCount] = useState(0);
    const participants = useParticipants();
    useEffect(() => {
        if (activeTab === "chat") setUnreadCount(0);
    }, [activeTab]);

    const chatRef = useRef<ClassroomChatHandle>(null);
    const [openPoll, setOpenPoll] = useState<any>(null);
    const [pollLeaderboard, setPollLeaderboard] = useState<{
        questionText: string;
        top10: any[];
        totalSubmissions: number;
    } | null>(null);
    const [pollError, setPollError] = useState<string | null>(null);
    const openPollRef = useRef<any>(null);
    openPollRef.current = openPoll;

    const handlePollEvent = useCallback((payload: any) => {
        if (payload.event === "POLL_CREATED") {
            setOpenPoll(payload.poll);
            setPollError(null);
        } else if (payload.event === "POLL_CLOSED") {
            setOpenPoll(null);
            setPollLeaderboard({
                questionText: openPollRef.current?.questionText || "",
                top10: payload.top10,
                totalSubmissions: payload.totalSubmissions,
            });
        } else if (payload.type === "POLL_ERROR") {
            setPollError(payload.error);
            setTimeout(() => setPollError(null), 4000);
        }
    }, []);

    // "Show results" button on a poll's chat log entry - fetches an
    // arbitrary (possibly long-past) poll's results on demand rather than
    // relying on the live POLL_CLOSED broadcast, which only ever reaches
    // whoever was connected at that exact moment.
    const handleShowPollResults = useCallback(async (pollId: string) => {
        try {
            const res = await fetch(`${getApiBaseUrl()}/polls/${pollId}/result`, {
                headers: { Authorization: `Bearer ${session?.access_token}` },
            });
            const data = await res.json();
            if (!data.success) return;
            setPollLeaderboard({
                questionText: data.poll.questionText,
                top10: data.top10,
                totalSubmissions: data.totalSubmissions,
            });
        } catch (err) {
            console.error("Failed to fetch poll results:", err);
        }
    }, [session]);

    // Reload resilience - a teacher refreshing mid-poll should still see it.
    useEffect(() => {
        if (!classId || !session?.access_token) return;
        fetch(`${getApiBaseUrl()}/polls/current/${classId}`, {
            headers: { Authorization: `Bearer ${session.access_token}` },
        })
            .then((res) => res.json())
            .then((data) => {
                if (data.success && data.poll) setOpenPoll(data.poll);
            })
            .catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [classId, session?.access_token]);

    const screenShareTracks = useTracks([Track.Source.ScreenShare]);
    const cameraTracks = useTracks([Track.Source.Camera]);
    const hostCamera = cameraTracks.find((t) =>
        t.participant.identity.includes("-teacher"),
    );

    useEffect(() => {
        if (!classId || !session?.access_token || !roomSid) return;
        let isMounted = true;
        let ws: WebSocket | null = null;
        let pingInterval: any;
        let reconnectTimer: any;
        let attempt = 0;

        // This socket is the sole write path for persisting whiteboard
        // events (teacher → chat-webhook-service → whiteboard_events) - it
        // is NOT the same connection as LiveKit's room, so a silent drop
        // here leaves the LiveKit session (and this component) looking
        // completely healthy while every stroke the teacher draws afterward
        // is lost. Confirmed in prod: a real class had a 56-minute gap in
        // whiteboard_events with the teacher's LiveKit session continuously
        // connected the whole time - this effect had no onclose/reconnect
        // at all, so once the socket died (network blip, server restart,
        // whatever) it just stayed dead until something UNRELATED happened
        // to remount this effect (e.g. the `session` prop changing on a
        // token refresh) hours later. Same exponential-backoff reconnect
        // pattern as useChat.tsx's inbox socket.
        const connect = () => {
            if (!isMounted) return;
            const wsBase = getWsBaseUrl();
            const wsUrl = `${wsBase}/classroom/stream?token=${session.access_token}&classId=${classId}&sessionId=${roomSid}`;
            ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => {
                attempt = 0;
                console.log(
                    "Connected to chat/whiteboard relay with session",
                    roomSid,
                );
            };

            if (pingInterval) clearInterval(pingInterval);
            pingInterval = setInterval(() => {
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: "ping" }));
                }
            }, 20000);

            ws.onclose = () => {
                if (!isMounted) return;
                attempt++;
                const delay = Math.min(1000 * Math.pow(1.5, attempt), 30000);
                console.warn(
                    `[Whiteboard relay] socket closed, reconnecting in ${delay}ms (attempt ${attempt})`,
                );
                reconnectTimer = setTimeout(connect, delay);
            };
        };

        connect();

        return () => {
            isMounted = false;
            clearInterval(pingInterval);
            clearTimeout(reconnectTimer);
            ws?.close();
        };
    }, [classId, session, roomSid]);

    // Returns whether the payload actually went out - callers that track
    // "have I sent a keyframe yet" (the persistence block below) need this:
    // silently no-op'ing when the socket isn't open yet is fine for the
    // OLD always-full-scene design (the next successful send is self-
    // healing regardless), but is a real bug for keyframe/diff persistence
    // - marking a keyframe "sent" when it never left the browser strands
    // every subsequent diff with nothing to anchor to until the next
    // scheduled keyframe (90s later). Confirmed live: the very first
    // onChange tick can fire before this WS finishes connecting.
    const sendToRelay = (payload: any): boolean => {
        if (wsRef.current && wsRef.current.readyState === 1) {
            wsRef.current.send(JSON.stringify(payload));
            return true;
        }
        return false;
    };

    // Offloads a pasted/dropped image's bytes to S3 before it's persisted --
    // the live LiveKit peer-sync path (publishLiveSync) still ships the real
    // dataURL point-to-point, unchanged, since that's ephemeral and never
    // touches Postgres. Only what gets written to whiteboard_events (via
    // sendToRelay below) is thinned to a `{ s3Path }` reference, since that's
    // the copy that stuck around forever and grew unboundedly (see the
    // "~1.4GB" comment on the onChange handler below). Runs async and reports
    // its own separate small EXCALIDRAW_DIFF once uploads finish, decoupled
    // from the onChange tick that triggered it, rather than blocking or
    // racing the normal element-diff relay send.
    const uploadAndRelayFiles = async (filesToUpload: any[]) => {
        const apiBase = getApiBaseUrl();
        const thinned: any[] = [];
        for (const f of filesToUpload) {
            try {
                const ext = (f.mimeType || "image/png").split("/")[1] || "png";
                const uploadUrlRes = await fetch(
                    `${apiBase}/whiteboard/${classId}/image-upload-url`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${session?.access_token}`,
                        },
                        body: JSON.stringify({ fileName: `${f.id}.${ext}` }),
                    },
                );
                const uploadUrlData = await uploadUrlRes.json();
                if (!uploadUrlData.success) throw new Error(uploadUrlData.error || "no upload url");
                const blob = await (await fetch(f.dataURL)).blob();
                await fetch(uploadUrlData.signedUrl, { method: "PUT", body: blob });
                const ref = { mimeType: f.mimeType, created: f.created, s3Path: uploadUrlData.path };
                uploadedFileRefRef.current.set(f.id, ref);
                thinned.push({ id: f.id, ...ref });
            } catch (err) {
                // Offload failed -- fall back to persisting/broadcasting the real
                // file so the image isn't silently lost, at the cost of the
                // DB-bloat/message-size risk this was meant to avoid.
                console.warn("[Whiteboard] image S3 offload failed, using inline copy:", err);
                thinned.push(f);
            }
        }
        if (thinned.length === 0) return;
        // Persistence (WS relay -> DB) uses "EXCALIDRAW_DIFF" -- same
        // convention as every other diffed persistence row.
        sendToRelay({
            type: "EXCALIDRAW_DIFF",
            elements: [],
            files: thinned,
            viewport: latestLiveViewportRef.current,
            timestamp: Date.now(),
        });
        // Live LiveKit peers only ever listen for "EXCALIDRAW_SYNC" (that's
        // the one message type every receiver's handleDataReceived branches
        // on) -- reusing the relay's "EXCALIDRAW_DIFF" label here would go
        // out on the wire and be silently ignored by every student/admin
        // client. Zero elements, so this only ever adds the file.
        try {
            if (room.state === "connected" || (room.state as any) === 2) {
                const encoder = new TextEncoder();
                room.localParticipant.publishData(
                    encoder.encode(JSON.stringify({
                        type: "EXCALIDRAW_SYNC",
                        elements: [],
                        files: thinned,
                        viewport: latestLiveViewportRef.current,
                        timestamp: Date.now(),
                    })),
                    { reliable: true },
                ).catch((err: unknown) => {
                    console.warn("[Whiteboard] live image-ref publish rejected:", err);
                    reportDiagnostic("WHITEBOARD_PUBLISH_REJECTED", "warning", String((err as any)?.message ?? err), { context: "image-ref" });
                });
            }
        } catch (err) {
            console.warn("[Whiteboard] live image-ref publish failed:", err);
        }
    };

    // Counterpart to uploadAndRelayFiles: turns S3-referenced file entries
    // loaded from history back into real dataURLs Excalidraw can render,
    // batch-signing every path in one call rather than one round-trip per
    // image. A file that already has a dataURL (never got offloaded, or the
    // offload itself fell back to inline) is added as-is, unchanged.
    const hydrateAndAddFiles = async (rawFiles: any[]) => {
        if (!excalidrawAPI || rawFiles.length === 0) return;
        const ready = rawFiles.filter((f) => f.dataURL);
        const needsSigning = rawFiles.filter((f) => !f.dataURL && f.s3Path);
        if (ready.length > 0) excalidrawAPI.addFiles(ready);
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
                    return { id: f.id, mimeType: f.mimeType, created: f.created, dataURL };
                }),
            );
            excalidrawAPI.addFiles(hydrated);
        } catch (err) {
            console.warn("[Whiteboard] failed to hydrate S3-backed image(s):", err);
        }
    };

    // Live LiveKit-peer whiteboard sync - sends only elements whose
    // versionNonce changed since the last successful publish (Excalidraw
    // bumps versionNonce on every mutation, including deletes, which just
    // flip `isDeleted: true` rather than removing the element - so this
    // naturally covers erasing too). Receivers merge this via Excalidraw's
    // own `reconcileElements`, which is version-aware and idempotent, so a
    // partial/out-of-order/duplicate delivery is always safe to apply.
    //
    // This replaces resending the ENTIRE scene on every single onChange tick,
    // which grew unboundedly with board size - once that full-scene JSON
    // crossed LiveKit's per-message size limit, `publishData` started
    // throwing on every call (silently swallowed below), so a viewer stopped
    // receiving ANY further updates until "Clear" reset the payload back
    // down to nothing. Diffing keeps the steady-state payload tiny regardless
    // of how much the board has accumulated, which also directly cuts the
    // serialization/transmission delay large payloads were adding.
    const publishLiveSync = useCallback(
        async (elements: readonly any[], viewport: { scrollX: number; scrollY: number; zoom: number }, files: any[]) => {
            if (!(room.state === "connected" || (room.state as any) === 2)) return;
            if (Date.now() < liveSyncBackoffUntilRef.current) return;
            const changed = elements.filter(
                (el: any) => lastSentVersionsRef.current.get(el.id) !== el.versionNonce,
            );
            if (changed.length === 0 && files.length === 0) return;
            const encoder = new TextEncoder();
            const makePayload = (chunk: any[], isFirst: boolean) => ({
                type: "EXCALIDRAW_SYNC",
                elements: chunk,
                files: isFirst && files.length > 0 ? files : undefined,
                viewport: isFirst ? viewport : undefined,
                timestamp: Date.now(),
            });
            const chunks = changed.length > 0
                ? chunkElementsByByteBudget(changed, encoder, makePayload)
                : [{ chunk: [] as any[], encoded: encoder.encode(JSON.stringify(makePayload([], true))) }];
            // publishData resolves/rejects asynchronously - a plain try/catch
            // around the (unawaited) call below does NOT catch that rejection,
            // it surfaces as a global unhandled rejection instead (this is
            // exactly what client_diagnostics' UNHANDLED_REJECTION rows were).
            // Awaiting + catching per chunk means only the chunk that actually
            // failed to send stays unmarked (retried next tick); every chunk
            // that succeeded keeps its elements out of the retry set.
            for (const { chunk, encoded } of chunks) {
                try {
                    await room.localParticipant.publishData(encoded, { reliable: true });
                    chunk.forEach((el: any) =>
                        lastSentVersionsRef.current.set(el.id, el.versionNonce),
                    );
                    liveSyncBackoffMsRef.current = 500;
                } catch (err) {
                    console.warn("[Whiteboard] live publish chunk failed, will retry:", err);
                    reportDiagnostic("WHITEBOARD_PUBLISH_REJECTED", "warning", String((err as any)?.message ?? err), { context: "live-sync", chunkElementCount: chunk.length, chunkBytes: encoded.length });
                    if (/send queue is full/i.test(String((err as any)?.message ?? err))) {
                        liveSyncBackoffUntilRef.current = Date.now() + liveSyncBackoffMsRef.current;
                        liveSyncBackoffMsRef.current = Math.min(liveSyncBackoffMsRef.current * 2, 4000);
                        break;
                    }
                }
            }
        },
        [room],
    );

    // Periodic full-resync heartbeat: bounds how far a viewer can ever drift
    // from the teacher's actual board, independent of whether the teacher is
    // actively drawing (a paused teacher issues no onChange ticks to trigger
    // a catch-up). Clearing the versions map makes every current element
    // look "changed", so the next publishLiveSync call below naturally
    // resends the full current scene as a normal diff-shaped payload.
    useEffect(() => {
        if (!excalidrawAPI || isScreenshareWhiteboard) return;
        const interval = setInterval(() => {
            lastSentVersionsRef.current.clear();
            const elements = excalidrawAPI.getSceneElements();
            const appState = excalidrawAPI.getAppState();
            const viewport = {
                scrollX: appState.scrollX,
                scrollY: appState.scrollY,
                zoom: appState.zoom?.value ?? 1,
            };
            publishLiveSync(elements, viewport, []);

            // Safety net for the persistence keyframe specifically: if it's due
            // (per RELAY_KEYFRAME_INTERVAL_MS) but hasn't gone out yet - e.g. the
            // teacher drew once right at join, before the relay WS finished
            // connecting, and then went idle with no further onChange ticks to
            // retry on - this piggybacks on the same heartbeat interval so it
            // isn't stranded indefinitely. Same "only commit on confirmed send"
            // discipline as the onChange handler.
            const now = Date.now();
            const keyframeDue =
                lastRelayKeyframeAtRef.current === 0 ||
                now - lastRelayKeyframeAtRef.current >= RELAY_KEYFRAME_INTERVAL_MS;
            if (keyframeDue) {
                const sent = sendToRelay({
                    type: "EXCALIDRAW_SYNC",
                    elements,
                    viewport,
                    timestamp: now,
                });
                if (sent) {
                    lastRelaySentAtRef.current = now;
                    lastRelayKeyframeAtRef.current = now;
                    lastRelaySentVersionsRef.current = new Map(
                        elements.map((el: any) => [el.id, el.versionNonce]),
                    );
                }
            }
        }, LIVE_RESYNC_INTERVAL_MS);
        return () => clearInterval(interval);
    }, [excalidrawAPI, publishLiveSync]);

    useEffect(() => {
        // Guarded to fire exactly once per join: `session` is a dep because we need
        // its access_token, but Supabase replaces that object on every background
        // token refresh (roughly every ~10min, or on tab focus) - without this ref,
        // each refresh reran the fetch+replay and stomped the teacher's in-progress
        // drawing with a stale server snapshot, which read as strokes randomly
        // glitching/disappearing mid-session.
        if (historyFetchedRef.current) return;
        // Screenshare-mode classes never write whiteboard_events in the first
        // place (see the onChange guard above) - nothing to fetch.
        if (isScreenshareWhiteboard) return;

        const fetchWhiteboardHistory = async () => {
            try {
                const apiBase = getApiBaseUrl();
                const res = await fetch(
                    `${apiBase}/whiteboard/history/${classId}?sessionId=${roomSid}`,
                    {
                        headers: {
                            Authorization: `Bearer ${session?.access_token}`,
                        },
                    },
                );
                const data = await res.json();
                if (data.events && data.events.length > 0 && excalidrawAPI) {
                    // Reconstruct from keyframe(s) + diffs rather than replacing the
                    // scene on every row - an EXCALIDRAW_SYNC row is a full scene
                    // (replace the working map wholesale), an EXCALIDRAW_DIFF row is
                    // only the elements that changed since the previous persisted
                    // row (merge into the map by id, keyed the same way Excalidraw's
                    // own reconcile does). Applying a diff's partial `elements` via a
                    // plain `updateScene` replace - what this used to do - would wipe
                    // out everything NOT in that diff.
                    let sceneMap = new Map<string, any>();
                    data.events.forEach((evt: any) => {
                        try {
                            const payload = JSON.parse(evt.payloadJsonb);
                            if (payload.type === "EXCALIDRAW_SYNC") {
                                sceneMap = new Map(payload.elements.map((el: any) => [el.id, el]));
                            } else if (payload.type === "EXCALIDRAW_DIFF") {
                                for (const el of payload.elements) sceneMap.set(el.id, el);
                            } else if (payload.type === "TOGGLE_BOARD") {
                                setBoardEnabled(payload.enabled);
                                return;
                            } else {
                                return;
                            }
                            if (payload.files && payload.files.length > 0) {
                                payload.files.forEach((f: any) =>
                                    sentFileIdsRef.current.add(f.id),
                                );
                                pendingFileHydrationRef.current.push(...payload.files);
                            }
                        } catch (e) {}
                    });
                    // Must run BEFORE updateScene -- hydrateAndAddFiles's
                    // synchronous prefix (through its first await) registers
                    // at least the loading-spinner placeholder for every
                    // fileId; if the image ELEMENTS render first with no
                    // file behind them at all, Excalidraw shows its own
                    // default broken-image icon for a frame before the
                    // spinner takes over instead of going straight to it.
                    const hydratePromise = hydrateAndAddFiles(pendingFileHydrationRef.current);
                    excalidrawAPI.updateScene({
                        elements: Array.from(sceneMap.values()),
                    });
                    await hydratePromise;
                    pendingFileHydrationRef.current = [];
                }
            } catch (err) {
                console.error("Failed to load historic drawing:", err);
            }
        };

        if (excalidrawAPI && roomSid) {
            historyFetchedRef.current = true;
            fetchWhiteboardHistory();
        }
    }, [excalidrawAPI, classId, session, roomSid]);

    useEffect(() => {
        const handleDataReceived = (payload: Uint8Array, participant: any) => {
            try {
                const decoder = new TextDecoder();
                const message = JSON.parse(decoder.decode(payload));
                // No student has a whiteboard to sync in screenshare mode, so no
                // REQUEST_SYNC should ever arrive - defensive no-op if one does.
                if (message.type === "REQUEST_SYNC" && excalidrawAPI && !isScreenshareWhiteboard) {
                    broadcastFullSync();
                }
            } catch (err) {}
        };
        room.on(RoomEvent.DataReceived, handleDataReceived);
        return () => {
            room.off(RoomEvent.DataReceived, handleDataReceived);
        };
    }, [room, excalidrawAPI, isScreenshareWhiteboard, broadcastFullSync]);

    const handleClearWhiteboard = () => {
        if (excalidrawAPI) {
            excalidrawAPI.updateScene({ elements: [] });
            // A full clear can't go through publishLiveSync's diff - an empty
            // `elements` array has nothing to compare against the versions
            // map, so it would produce an empty (no-op) diff instead of
            // telling anyone to clear. Broadcast it as its own tiny, explicit
            // signal instead, and reset the tracking map so post-clear
            // strokes are diffed against a clean slate.
            lastSentVersionsRef.current.clear();
            // Screenshare-mode classes have no live-sync or relay listeners for
            // this - the local scene clear above is all that's needed.
            if (isScreenshareWhiteboard) return;
            if (room.state === "connected" || (room.state as any) === 2) {
                try {
                    const encoder = new TextEncoder();
                    room.localParticipant.publishData(
                        encoder.encode(JSON.stringify({ type: "CLEAR_BOARD", timestamp: Date.now() })),
                        { reliable: true },
                    ).catch((err: unknown) => {
                        console.warn("[Whiteboard] CLEAR_BOARD publish rejected:", err);
                        reportDiagnostic("WHITEBOARD_PUBLISH_REJECTED", "warning", String((err as any)?.message ?? err), { context: "clear-board" });
                    });
                } catch (err) {}
            }
            // This IS a real full-scene keyframe (an empty one) - reset the
            // relay tracking map/timer so it's treated as such, not diffed
            // against pre-clear versions. Only commit that reset if the send
            // actually went out (same reasoning as the onChange handler) - if
            // the relay WS happens to be down right now, the next onChange
            // tick (or the periodic heartbeat) will still see a keyframe as
            // due and retry, instead of falsely believing the clear persisted.
            const clearedAt = Date.now();
            const sent = sendToRelay({
                type: "EXCALIDRAW_SYNC",
                elements: [],
                timestamp: clearedAt,
            });
            if (sent) {
                lastRelaySentVersionsRef.current.clear();
                lastRelayKeyframeAtRef.current = clearedAt;
            }
        }
    };

    const handleToggleBoard = () => {
        const newEnabled = !boardEnabled;
        setBoardEnabled(newEnabled);
        // Screenshare-mode classes have no listener for this on the student
        // side - just flip the local visibility state above.
        if (isScreenshareWhiteboard) return;
        const payload = { type: "TOGGLE_BOARD", enabled: newEnabled };
        const encoder = new TextEncoder();
        if (room.state === "connected" || (room.state as any) === 2) {
            try {
                room.localParticipant.publishData(
                    encoder.encode(JSON.stringify(payload)),
                    { reliable: true },
                ).catch((err: unknown) => {
                    console.warn("[Whiteboard] TOGGLE_BOARD publish rejected:", err);
                    reportDiagnostic("WHITEBOARD_PUBLISH_REJECTED", "warning", String((err as any)?.message ?? err), { context: "toggle-board" });
                });
            } catch (err) {}
        }
        sendToRelay(payload);
    };

    // Broadcasts + persists which pane (whiteboard vs screenshare) is primary
    // right now - same reliable-LiveKit + WS-relay double-send as TOGGLE_BOARD
    // above, so both currently-connected students and a late joiner (via the
    // whiteboard history catch-up) agree with the teacher.
    const changeTeacherView = useCallback((view: "WHITEBOARD" | "SCREENSHARE") => {
        setTeacherView(view);
        const payload = { type: "VIEW_MODE", view, timestamp: Date.now() };
        if (room.state === "connected" || (room.state as any) === 2) {
            try {
                const encoder = new TextEncoder();
                room.localParticipant.publishData(
                    encoder.encode(JSON.stringify(payload)),
                    { reliable: true },
                ).catch((err: unknown) => {
                    console.warn("[Whiteboard] VIEW_MODE publish rejected:", err);
                    reportDiagnostic("WHITEBOARD_PUBLISH_REJECTED", "warning", String((err as any)?.message ?? err), { context: "view-mode" });
                });
            } catch (err) {}
        }
        sendToRelay(payload);
    }, [room, sendToRelay]);

    // Auto-pick a sensible default on each share start/stop (screenshare when
    // one begins, whiteboard when the last one ends) without fighting a
    // manual switch the teacher makes mid-share.
    const prevScreenShareCountRef = useRef(0);
    useEffect(() => {
        // Screenshare-mode classes always show the teacher their own local
        // Excalidraw canvas - there's no separate "pane" to auto-switch, the
        // screenshare itself is what students see (via a real OS/browser
        // screen-share capture, not this in-room pane toggle).
        if (isScreenshareWhiteboard) return;
        const had = prevScreenShareCountRef.current > 0;
        const has = screenShareTracks.length > 0;
        if (!had && has) changeTeacherView("SCREENSHARE");
        else if (had && !has) changeTeacherView("WHITEBOARD");
        prevScreenShareCountRef.current = screenShareTracks.length;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [screenShareTracks.length]);

    // Recording is opt-in: it does NOT auto-start. This button is what actually
    // turns recording on - /api/start-recording marks the room recording-active
    // (so the webhook then captures every published track, incl. late ones) and
    // scans currently-published tracks. If the class has recordingEnabled=false
    // the server refuses and the button surfaces that (the teacher can't record
    // a class where recording isn't permitted). Once recording, clicking again
    // is a harmless re-sync (re-scans for any track the webhook missed).
    // Same opt-in semantics as the LiveKit path below (recording never
    // auto-starts) - arms the local queue, then scans every currently-live
    // track (mirrors /api/start-recording's own "scan currently-published
    // tracks" proactive pass, just client-side and one-shot since there's no
    // late-webhook race to retry against - RoomEvent listeners already catch
    // anything that publishes after this point).
    const handleStartRecordingClient = () => {
        const recorder = clientRecorderRef.current;
        if (!recorder) return;
        recorder.arm();
        setRecordingActive(true);

        const sourceToTrackType = (source: Track.Source): ClientTrackType | null => {
            if (source === Track.Source.Camera) return "camera";
            if (source === Track.Source.Microphone) return "microphone";
            if (source === Track.Source.ScreenShare) return "screen";
            if (source === Track.Source.ScreenShareAudio) return "screen_audio";
            return null;
        };
        const scanParticipant = (participant: typeof localParticipant) => {
            const isLocal = participant.identity === localParticipant.identity;
            for (const pub of participant.trackPublications.values()) {
                const trackType = sourceToTrackType(pub.source);
                if (!trackType || !pub.track?.mediaStreamTrack) continue;
                // Own tracks must go through the same addon-aware resolver
                // as handleLocalPublished (buildLocalGetTrack) - a plain
                // `pub.track.mediaStreamTrack` closure here would silently
                // win the recorder's dedup-by-identity+trackType race
                // whenever Record is clicked (arm() only just flipped
                // `armed` true, so THIS enqueue is typically the first one
                // that actually sticks) and record raw/unwatermarked
                // tracks despite an addon toggle showing "on" - see
                // buildLocalGetTrack's own comment for the confirmed
                // live repro. Remote participants have no local addon refs
                // to consult, so the plain closure is correct for them.
                const getTrack = isLocal
                    ? buildLocalGetTrack(trackType, pub)
                    : () => pub.track?.mediaStreamTrack;
                recorder.enqueue(participant.identity, trackType, getTrack);
            }
        };
        scanParticipant(localParticipant);
        for (const p of room.remoteParticipants.values()) scanParticipant(p as any);
    };

    // Economy-mode twin of handleStartRecordingClient above - arms the
    // recorder + mixer, then scans every currently-live participant: mic
    // tracks seed the mixer, a live screenshare (if any) starts the one
    // combined economy job right away instead of waiting for a fresh
    // TrackSubscribed/LocalTrackPublished event.
    const handleStartRecordingEconomy = () => {
        const recorder = clientRecorderRef.current;
        const mixer = economyMixerRef.current;
        if (!recorder || !mixer) return;
        recorder.arm();
        setRecordingActive(true);

        const scanParticipant = (participant: typeof localParticipant) => {
            const isLocal = participant.identity === localParticipant.identity;
            for (const pub of participant.trackPublications.values()) {
                if (!pub.track?.mediaStreamTrack) continue;
                if (pub.source === Track.Source.Microphone) {
                    mixer.addSource(
                        participant.identity,
                        isLocal ? (micGraphOutputTrackRef.current ?? pub.track.mediaStreamTrack) : pub.track.mediaStreamTrack,
                    );
                } else if (pub.source === Track.Source.ScreenShare) {
                    const getTrack = isLocal
                        ? buildLocalGetTrack("screen", pub)
                        : () => pub.track?.mediaStreamTrack;
                    recorder.enqueue(ECONOMY_JOB_IDENTITY, "economy", getTrack, () => economyMixerRef.current?.outputTrack);
                }
            }
        };
        scanParticipant(localParticipant);
        for (const p of room.remoteParticipants.values()) scanParticipant(p as any);
    };

    // Client-mode recording used to be opt-in (teacher had to click Record
    // every time), which meant a class with recordingEnabled=true - same DB
    // flag the livekit path already auto-starts from server-side in
    // teacherJoinRoom - silently recorded nothing unless the teacher
    // remembered to click the button. Auto-arm here to match that same
    // "recordingEnabled means it just happens" expectation; the button
    // stays as a harmless manual re-sync (re-scans any track this missed),
    // same semantics the livekit path already documents for its own button.
    const autoRecordArmedRef = useRef(false);
    useEffect(() => {
        if ((recordingMode !== "client" && recordingMode !== "economy") || !recordingEnabled) return;
        if (autoRecordArmedRef.current) return;
        // The recorder-construction effect above runs earlier in this same
        // component (declared first, same commit) so clientRecorderRef.current
        // is already populated by the time this runs, even on first mount.
        // For economy mode, the mixer-construction effect is declared right
        // alongside it, so economyMixerRef.current is equally ready here.
        if (!clientRecorderRef.current) return;
        if (recordingMode === "economy" && !economyMixerRef.current) return;
        autoRecordArmedRef.current = true;
        if (recordingMode === "economy") {
            handleStartRecordingEconomy();
        } else {
            handleStartRecordingClient();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [recordingMode, recordingEnabled]);

    const handleStartRecording = async () => {
        if (recordingMode === "client") {
            handleStartRecordingClient();
            return;
        }
        if (recordingMode === "economy") {
            handleStartRecordingEconomy();
            return;
        }
        if (syncState === "syncing") return;
        setSyncState("syncing");
        try {
            const apiBase = getApiBaseUrl();
            const res = await fetch(`${apiBase}/api/start-recording`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session?.access_token}`,
                },
                body: JSON.stringify({
                    room: classId,
                    startedAt: Date.now(),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data?.success === false) {
                throw new Error(data?.error || `status ${res.status}`);
            }
            setSyncState("success");
        } catch (err) {
            console.warn("Failed to start recording:", err);
            setSyncState("error");
        } finally {
            setTimeout(() => setSyncState("idle"), 2000);
        }
    };

    const recordingStatus: "idle" | "starting" | "recording" = !recordingActive
        ? "idle"
        : recordingMode === "client" || recordingMode === "economy"
          ? "recording"
          : queuedTrackTypes.length > 0
            ? "starting"
            : "recording";

    let OverlayContent = null;

    // A pin key is either a bare identity (camera) or `${identity}::screen`
    // (that participant's screenshare, pinned as its own entry so multiple
    // simultaneous screenshares - or a screenshare alongside its owner's
    // camera - can each be pinned/unpinned independently).
    const pinnedTrack = pinnedIdentity
        ? isScreenPinKey(pinnedIdentity)
            ? (screenShareTracks.find(
                  (t) => t.participant.identity === identityFromPinKey(pinnedIdentity),
              ) ?? null)
            : (cameraTracks.find(
                  (t) => t.participant.identity === pinnedIdentity,
              ) ?? null)
        : null;

    if (pinnedIdentity && pinnedTrack) {
        OverlayContent = (
            <div className="absolute inset-0 z-10 bg-slate-950 overflow-hidden">
                <ParticipantTile
                    trackRef={pinnedTrack}
                    style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                    }}
                />
                <div className="absolute top-3 left-3 bg-[#11224E]/90 text-white text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5">
                    <svg
                        width="10"
                        height="10"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                    >
                        <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                    </svg>
                    {pinnedTrack.participant.name ||
                        pinnedTrack.participant.identity}
                </div>
                <button
                    onClick={() => setPinnedIdentity(null)}
                    className="absolute top-3 right-3 bg-black/60 text-white text-xs font-semibold px-2.5 py-1 rounded-full hover:bg-black/80 transition-all"
                >
                    Unpin
                </button>
            </div>
        );
    } else if (!isScreenshareWhiteboard && teacherView === "SCREENSHARE" && screenShareTracks.length > 0) {
        const track = screenShareTracks[0];
        OverlayContent = (
            <div className="absolute inset-0 z-10 bg-black overflow-hidden">
                <ParticipantTile
                    trackRef={track}
                    style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                    }}
                />
            </div>
        );
    }

    const MainPaneContent = (
        // Capped to a ~16:9-plus-a-bit box in portrait on a small screen - a
        // full-height whiteboard there was overkill and left no room for the
        // participant strip below it. Landscape (phone or tablet) and lg+
        // keep the original fill-the-space behavior; isFullscreen always
        // fills regardless of orientation.
        <div className={`fw-canvas-pane relative overflow-hidden bg-slate-950 ${isFullscreen ? "flex-grow" : "max-lg:portrait:flex-none max-lg:portrait:h-[58vh] flex-grow"}`}>
            {/* Excalidraw's own bottom-left footer (zoom %, undo/redo, its
                collapsed hamburger) duplicates controls we already have and
                eats real estate below `lg` - the Tailwind arbitrary selector
                version of this rule wasn't picked up by the JIT scanner, so
                a plain <style> tag instead. */}
            <style>{`
                @media (max-width: 1023px) {
                    .App-toolbar { display: none !important; }
                }
            `}</style>
            {/* Excalidraw stays mounted at all times - toggling `boardEnabled` only
                hides it visually (visibility, not unmount) so its internal element
                state survives a hide/show cycle instead of remounting blank. */}
            <div
                className="absolute inset-0 z-0 bg-[#f3f7fb] dark:bg-slate-950"
                style={{
                    height: "100%",
                    width: "100%",
                    visibility: boardEnabled ? "visible" : "hidden",
                }}
            >
                    <Excalidraw
                        excalidrawAPI={(api: any) => setExcalidrawAPI(api)}
                        // Uncontrolled on purpose - Excalidraw's own menu has a
                        // light/dark toggle, and re-passing a controlled `theme`
                        // prop derived from the app's own color scheme on every
                        // render (which `onChange` below triggers constantly)
                        // stomped that choice back to the app theme on the very
                        // next stroke. `initialData` only seeds the starting
                        // value once; after that the user's own pick sticks.
                        initialData={{ appState: { theme: colorScheme as any, gridModeEnabled: true } }}
                        onChange={(elements: any, appState: any, files: any) => {
                            // Screenshare-mode classes never live-sync or persist whiteboard
                            // state - no student mirrors this board, it's only ever seen
                            // through the teacher's own screenshare track. The canvas itself
                            // still updates locally regardless (Excalidraw manages its own
                            // internal render state independent of this callback).
                            if (isScreenshareWhiteboard) return;

                            // `files` is Excalidraw's full accumulated binary-file store
                            // (images from the image tool, paste, or drag-drop) - it holds
                            // every file used so far, not just new ones, so resending it
                            // whole on every pointer-move would replay every image on every
                            // stroke. Diff against what's already gone out and only ever
                            // send newly-seen files, exactly once each.
                            const newFiles = Object.values(files).filter(
                                (f: any) => !sentFileIdsRef.current.has(f.id),
                            );
                            newFiles.forEach((f: any) => sentFileIdsRef.current.add(f.id));
                            if (newFiles.length > 0) {
                                uploadAndRelayFiles(newFiles);
                            }

                            // Viewport (pan/zoom) rides in the same payload as the
                            // elements - the teacher is the only source of either,
                            // so students receiving this get both the content and
                            // exactly where the teacher is looking, in one message.
                            const viewport = {
                                scrollX: appState.scrollX,
                                scrollY: appState.scrollY,
                                zoom: appState.zoom?.value ?? 1,
                            };
                            latestLiveViewportRef.current = viewport;

                            // Live peer sync - diffed (see publishLiveSync) and
                            // throttled with a trailing-edge flush, so a fast burst
                            // of strokes coalesces into a few small messages instead
                            // of one message per pointer-move tick, and the very
                            // last stroke of a burst still always goes out even if
                            // it lands inside the throttle window.
                            const nowLive = Date.now();
                            const liveDueNow =
                                newFiles.length > 0 ||
                                nowLive - lastLivePublishAtRef.current >= LIVE_THROTTLE_MS;
                            if (liveDueNow) {
                                if (pendingLiveFlushTimerRef.current) {
                                    clearTimeout(pendingLiveFlushTimerRef.current);
                                    pendingLiveFlushTimerRef.current = null;
                                }
                                lastLivePublishAtRef.current = nowLive;
                                // Not newFiles here -- uploadAndRelayFiles (called above)
                                // already broadcasts a thinned {s3Path} reference for any
                                // new file over both the WS relay and this same LiveKit
                                // room, asynchronously once the S3 upload completes. This
                                // call used to also pass the RAW newFiles (full base64
                                // dataURL, unchunked) straight into publishLiveSync's own
                                // publishData, duplicating that broadcast and blowing past
                                // LiveKit's per-message size limit on any real image paste
                                // -- confirmed via real client_diagnostics UNHANDLED_REJECTION
                                // rows ("message larger than max-message-size") in prod.
                                publishLiveSync(elements, viewport, []);
                            } else if (!pendingLiveFlushTimerRef.current) {
                                const delay = Math.max(
                                    LIVE_THROTTLE_MS - (nowLive - lastLivePublishAtRef.current),
                                    0,
                                );
                                pendingLiveFlushTimerRef.current = setTimeout(() => {
                                    pendingLiveFlushTimerRef.current = null;
                                    lastLivePublishAtRef.current = Date.now();
                                    const freshElements =
                                        excalidrawAPI?.getSceneElements() ?? elements;
                                    publishLiveSync(
                                        freshElements,
                                        latestLiveViewportRef.current ?? viewport,
                                        [],
                                    );
                                }, delay);
                            }

                            // Persistence path (WS relay -> DB): a full-scene keyframe
                            // periodically, diffed elements (same versionNonce approach
                            // as publishLiveSync) otherwise. Every stored row used to be
                            // the complete board state - fine for a short class, but a
                            // long heavily-drawn one resent hundreds of KB every single
                            // checkpoint, growing unboundedly (one prod class reached
                            // ~1.4GB, OOM-crashing the EC2 box on replay). Readers
                            // (replay windowing, history/late-joiner catch-up) now
                            // reconstruct from "nearest keyframe + diffs since" instead
                            // of "last full sync" - see getWhiteboardReplayWindow's own
                            // comment (chat-webhook-service/src/classroom-controllers.ts).
                            const now = Date.now();
                            const relayChanged = elements.filter(
                                (el: any) => lastRelaySentVersionsRef.current.get(el.id) !== el.versionNonce,
                            );
                            const relayKeyframeDue =
                                lastRelayKeyframeAtRef.current === 0 ||
                                now - lastRelayKeyframeAtRef.current >= RELAY_KEYFRAME_INTERVAL_MS;
                            // A payload carrying a new file bypasses the throttle - losing
                            // it to a throttle skip would mean it's simply never persisted,
                            // since sentFileIdsRef already marked it sent and won't offer it
                            // again on a later, throttle-passing call.
                            if (
                                newFiles.length > 0 ||
                                now - lastRelaySentAtRef.current >= RELAY_THROTTLE_MS
                            ) {
                                if (relayKeyframeDue) {
                                    // Only commit "a keyframe went out" if it actually did -
                                    // confirmed live: the very first onChange tick can fire
                                    // before this WS finishes connecting, and sendToRelay
                                    // silently no-ops on a not-yet-open socket. Marking the
                                    // refs anyway would strand every subsequent diff with no
                                    // real keyframe to anchor to for a full 90s.
                                    const sent = sendToRelay({
                                        type: "EXCALIDRAW_SYNC",
                                        elements,
                                        // Files ride a separate, delayed EXCALIDRAW_DIFF once
                                        // uploadAndRelayFiles finishes offloading them to S3 --
                                        // see that function's comment.
                                        viewport,
                                        timestamp: now,
                                    });
                                    if (sent) {
                                        lastRelaySentAtRef.current = now;
                                        lastRelayKeyframeAtRef.current = now;
                                        elements.forEach((el: any) =>
                                            lastRelaySentVersionsRef.current.set(el.id, el.versionNonce),
                                        );
                                    }
                                } else if (relayChanged.length > 0 || newFiles.length > 0) {
                                    const sent = sendToRelay({
                                        type: "EXCALIDRAW_DIFF",
                                        elements: relayChanged,
                                        viewport,
                                        timestamp: now,
                                    });
                                    if (sent) {
                                        lastRelaySentAtRef.current = now;
                                        relayChanged.forEach((el: any) =>
                                            lastRelaySentVersionsRef.current.set(el.id, el.versionNonce),
                                        );
                                    }
                                }
                            }
                        }}
                    />
            </div>
            {!boardEnabled && (
                <div className="absolute inset-0 z-0">
                    {hostCamera ? (
                        <ParticipantTile
                            trackRef={hostCamera}
                            style={{
                                position: "absolute",
                                inset: 0,
                                width: "100%",
                                height: "100%",
                            }}
                        />
                    ) : (
                        <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                            <div className="text-center">
                                <Presentation
                                    size={48}
                                    className="mx-auto mb-4 opacity-50"
                                />
                                <p>Board hidden</p>
                            </div>
                        </div>
                    )}
                </div>
            )}
            {OverlayContent}
        </div>
    );

    if (!joined) {
        const displayName =
            session?.user?.user_metadata?.full_name ||
            session?.user?.email ||
            "Teacher";
        return (
            <PreJoinScreen
                displayName={displayName}
                role="TEACHER"
                avatarUrl={avatarUrl}
                onJoin={handleJoin}
            />
        );
    }

    return (
        <>
            <GracefulExitModal
                exitState={exitState}
                countdown={countdown}
                pendingTracks={pendingTracks}
                isClassEnding={isClassEnding}
                endedByAdmin={endedByAdmin}
                tracks={recordingMode === "client" || recordingMode === "economy" ? clientProgress : undefined}
            />
            {showScreenshareNudge && (
                <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md overflow-hidden transform transition-all p-6 text-center">
                        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-[#11224E] flex items-center justify-center">
                            <ScreenShare size={22} className="text-white" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-2">
                            Share your whiteboard before you start
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                            This class only shows your board to students through a real screen share.
                            Click <span className="font-semibold text-[#F87B1B]">Share Whiteboard</span>{" "}
                            at the top of the screen (or below) once you're ready - until you do, students just see a
                            &quot;Waiting for teacher&apos;s screen&quot; placeholder.
                        </p>
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={async () => {
                                    setShowScreenshareNudge(false);
                                    await startWhiteboardScreenshare();
                                }}
                                className="w-full py-3 px-4 rounded-xl font-semibold bg-[#F87B1B] hover:bg-[#E06A0F] text-white transition-all shadow-sm"
                            >
                                Share Whiteboard Now
                            </button>
                            <button
                                onClick={() => setShowScreenshareNudge(false)}
                                className="w-full py-2 px-4 rounded-xl font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-all"
                            >
                                I'll do it myself
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showEndModal && (
                <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md overflow-hidden transform transition-all p-6">
                        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-2">
                            Leave or End Session?
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                            Would you like to just leave the room, or
                            permanently end the session for everyone?
                            {(recordingMode === "client" || recordingMode === "economy") && (
                                <span className="block mt-1 text-xs">
                                    Your browser is recording - either option waits for every
                                    upload to finish before you can leave.
                                </span>
                            )}
                        </p>
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={async () => {
                                    setShowEndModal(false);
                                    await onEndClassRequest();
                                    startGracefulExit(true);
                                }}
                                className="w-full py-3 px-4 rounded-xl font-semibold bg-rose-600 hover:bg-rose-700 text-white transition-all shadow-sm"
                            >
                                End Session for Everyone
                            </button>
                            <button
                                onClick={() => {
                                    setShowEndModal(false);
                                    startGracefulExit(false);
                                }}
                                className="w-full py-3 px-4 rounded-xl font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-all shadow-sm border border-slate-200 dark:border-slate-700"
                            >
                                Just Leave Room
                            </button>
                            <button
                                onClick={() => setShowEndModal(false)}
                                className="w-full mt-2 py-2 px-4 rounded-xl font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 transition-all"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Portrait phone stacks (whiteboard on top, panel below - there's
                width to spare but not much height there is height to spare
                but not width there); landscape phone/tablet and lg+ go
                side-by-side like a real video call, since landscape actually
                has the width for it even at phone size, just not the height
                a stacked layout would need. */}
            <div className="flex flex-col landscape:flex-row lg:flex-row h-screen pt-16 max-lg:landscape:pt-0 bg-[#f3f7fb] dark:bg-slate-950 max-lg:portrait:overflow-y-auto landscape:overflow-hidden lg:overflow-hidden text-slate-900 dark:text-slate-100">
            <div className="shrink-0 landscape:shrink landscape:flex-grow lg:shrink lg:flex-grow p-2 sm:p-3 flex flex-col gap-2 relative min-w-0 min-h-0">
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 flex-grow relative overflow-hidden flex flex-col">
                    <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center gap-2 bg-slate-50/50 dark:bg-slate-900/50 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                            <h2 className="font-bold text-sm truncate max-w-[220px] sm:max-w-[320px]" title={classTitle || "Live Classroom"}>
                                {classTitle || "Live Classroom"}
                            </h2>
                            <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                {formatElapsed(elapsedSec)}
                            </span>
                            {recordingStatus === "recording" && (
                                <span className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold uppercase tracking-wide shrink-0">
                                    <span className="relative flex w-1.5 h-1.5">
                                        <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75 animate-ping" />
                                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
                                    </span>
                                    Recording
                                </span>
                            )}
                            <NetworkDiagnosisButton authToken={session?.access_token} compact />
                        </div>
                        <div className="flex items-center gap-1">
                            {!isScreenshareWhiteboard && screenShareTracks.length > 0 && (
                                <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg mr-1">
                                    <button
                                        onClick={() => changeTeacherView("WHITEBOARD")}
                                        title="Show whiteboard to everyone"
                                        className={`text-xs font-semibold px-3 py-1.5 rounded-md transition-colors ${teacherView === "WHITEBOARD" ? "bg-white dark:bg-slate-700 shadow-sm text-[#11224E] dark:text-[#F87B1B]" : "text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                                    >
                                        Whiteboard
                                    </button>
                                    <button
                                        onClick={() => changeTeacherView("SCREENSHARE")}
                                        title="Show screen share to everyone"
                                        className={`text-xs font-semibold px-3 py-1.5 rounded-md transition-colors ${teacherView === "SCREENSHARE" ? "bg-white dark:bg-slate-700 shadow-sm text-[#11224E] dark:text-[#F87B1B]" : "text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                                    >
                                        Screen Share
                                    </button>
                                </div>
                            )}
                            {isScreenshareWhiteboard && (
                                <button
                                    onClick={startWhiteboardScreenshare}
                                    title="Students only see this board through your screen share - pick &quot;Entire Screen&quot; if your browser still shows a picker"
                                    className="group flex items-center h-7 px-2.5 gap-1.5 rounded-lg overflow-hidden transition-all duration-300 ease-in-out bg-[#11224E] text-white hover:bg-[#0d1b3d] mr-1"
                                >
                                    <ScreenShare size={14} className="shrink-0" />
                                    <span className="text-xs font-semibold whitespace-nowrap">
                                        {screenShareTracks.length > 0 ? "Sharing Whiteboard" : "Share Whiteboard"}
                                    </span>
                                </button>
                            )}
                            <button
                                onClick={handleToggleBoard}
                                className={`group flex items-center h-7 px-2 gap-0 rounded-lg overflow-hidden transition-all duration-300 ease-in-out ${boardEnabled ? "bg-[#11224E] text-white hover:bg-[#0d1b3d]" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"}`}
                            >
                                <LayoutPanelLeft size={16} className="shrink-0" />
                                <span className="max-w-0 group-hover:max-w-[90px] group-hover:ml-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold transition-[max-width,margin-left] duration-300 ease-in-out">
                                    {boardEnabled ? "Hide Board" : "Show Board"}
                                </span>
                            </button>
                            <button
                                onClick={handleClearWhiteboard}
                                className="group flex items-center h-7 px-2 gap-0 rounded-lg overflow-hidden transition-all duration-300 ease-in-out bg-amber-500 text-white hover:bg-amber-600"
                            >
                                <Eraser size={16} className="shrink-0" />
                                <span className="max-w-0 group-hover:max-w-[90px] group-hover:ml-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold transition-[max-width,margin-left] duration-300 ease-in-out">
                                    Clear board
                                </span>
                            </button>
                            <button
                                onClick={handleStartRecording}
                                disabled={syncState === "syncing"}
                                className={`group flex items-center h-7 px-2 gap-0 rounded-lg overflow-hidden transition-all duration-200 ${
                                    syncState === "syncing"
                                        ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-wait"
                                        : syncState === "success"
                                          ? "bg-emerald-600 text-white"
                                          : syncState === "error"
                                            ? "bg-red-600 text-white"
                                            : recordingStatus === "recording"
                                              ? "bg-red-500 text-white shadow-sm shadow-red-500/40"
                                              : recordingStatus === "starting"
                                                ? "bg-amber-500 text-white"
                                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700"
                                }`}
                            >
                                <span className="relative flex items-center justify-center w-4 h-4 shrink-0">
                                    {syncState === "syncing" ? (
                                        <Loader2
                                            size={16}
                                            className="animate-spin"
                                        />
                                    ) : syncState === "success" ? (
                                        <Check size={16} />
                                    ) : syncState === "error" ? (
                                        <InfoTriangle size={15} />
                                    ) : recordingStatus === "recording" ? (
                                        <>
                                            <span className="absolute inline-flex h-2.5 w-2.5 rounded-full bg-white opacity-75 animate-ping" />
                                            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
                                        </>
                                    ) : (
                                        <RecordDot
                                            size={16}
                                            className={
                                                recordingStatus === "starting"
                                                    ? "animate-pulse"
                                                    : ""
                                            }
                                        />
                                    )}
                                </span>
                                <span className="max-w-0 group-hover:max-w-[90px] group-hover:ml-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold transition-[max-width,margin-left] duration-300 ease-in-out">
                                    {syncState === "syncing"
                                        ? "Starting…"
                                        : syncState === "success"
                                          ? "Started"
                                          : syncState === "error"
                                            ? "Retry"
                                            : recordingStatus === "recording"
                                              ? "Recording"
                                              : recordingStatus === "starting"
                                                ? "Starting…"
                                                : "Record"}
                                </span>
                            </button>
                            {(recordingMode === "client" || recordingMode === "economy") && recordingActive && (() => {
                                // Named once instead of re-filtering the same array 3-4x per
                                // render, and - more importantly - drives a friendlier summary
                                // than the old permanent "0/5 success" framing, which reads as
                                // an ongoing failure to anyone who doesn't already know 0/5 is
                                // just "nothing has finished uploading yet, that's normal".
                                const confirmedCount = clientProgress.filter((t) => t.status === "confirmed").length;
                                const failedCount = clientProgress.filter((t) => t.status === "failed").length;
                                const pendingCount = clientProgress.length - confirmedCount - failedCount;
                                const totalCount = clientProgress.length;
                                return (
                                <div className="relative">
                                    {/* Icon-only trigger - the "Uploading N…" text label used to sit
                                        permanently in the header for the whole recording; the animated
                                        cloud (pulse while anything's still pending, spin cue via
                                        animate-pulse) communicates the same "still uploading" state
                                        without a growing text badge. Click still opens the same
                                        detailed per-track panel below. */}
                                    <button
                                        onClick={() => setShowQueuePanel((v) => !v)}
                                        title={
                                            confirmedCount === 0 && failedCount === 0
                                                ? `Uploading ${totalCount}…`
                                                : `${confirmedCount}/${totalCount} uploaded${failedCount > 0 ? `, ${failedCount} failed` : ""}`
                                        }
                                        className="relative flex items-center justify-center h-7 w-7 rounded-lg transition-all bg-[#11224E] text-white hover:bg-[#0d1b3d]"
                                    >
                                        <UploadCloud size={15} className={pendingCount > 0 ? "animate-pulse" : ""} />
                                        {failedCount > 0 ? (
                                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 border border-white dark:border-slate-900" />
                                        ) : pendingCount > 0 ? (
                                            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#F87B1B] animate-ping" />
                                        ) : null}
                                    </button>
                                    {showQueuePanel && (
                                        <div className="absolute top-full mt-2 right-0 w-72 max-h-80 overflow-y-auto bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-3 z-50 flex flex-col gap-1.5">
                                            <div className="px-1 mb-2">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="relative flex h-2 w-2 shrink-0">
                                                        <span className="absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75 animate-ping" />
                                                        <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                                                    </span>
                                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                                        Recording in progress
                                                    </p>
                                                </div>
                                                <p className="text-[11px] text-slate-400 mt-0.5">
                                                    {confirmedCount} of {totalCount} segment{totalCount === 1 ? "" : "s"} uploaded so far
                                                    {pendingCount > 0 ? ` · ${pendingCount} in progress` : ""}
                                                </p>
                                            </div>
                                            {clientProgress.length === 0 ? (
                                                <p className="text-xs text-slate-400 px-1 py-2">
                                                    No tracks recording yet.
                                                </p>
                                            ) : (
                                                clientProgress.map((t) => {
                                                    const Icon = TRACK_ICON[t.trackType] ?? TRACK_ICON.camera;
                                                    return (
                                                        <div
                                                            key={`${t.identity}-${t.trackType}`}
                                                            className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                                                        >
                                                            <Icon size={15} className="text-slate-400 shrink-0" />
                                                            <div className="flex-1 min-w-0">
                                                                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                                                                    {shortIdentity(t.identity)}
                                                                </p>
                                                                <p className="text-[11px] text-slate-400 truncate">
                                                                    {TRACK_LABEL[t.trackType] ?? t.trackType}
                                                                </p>
                                                            </div>
                                                            {t.status === "confirmed" ? (
                                                                <Check size={15} className="text-emerald-500 shrink-0" />
                                                            ) : t.status === "failed" ? (
                                                                <InfoTriangle size={15} className="text-amber-500 shrink-0" />
                                                            ) : t.status === "queued" ? (
                                                                <span className="text-[11px] font-medium text-slate-400 shrink-0">
                                                                    Queued
                                                                </span>
                                                            ) : (
                                                                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#F87B1B] shrink-0 capitalize">
                                                                    <Loader2 size={12} className="animate-spin" />
                                                                    {t.status}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })
                                            )}
                                        </div>
                                    )}
                                </div>
                                );
                            })()}
                            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                            <button
                                onClick={() => setShowEndModal(true)}
                                className="group flex items-center h-7 px-2 gap-0 rounded-lg overflow-hidden transition-all duration-300 ease-in-out shadow-sm bg-rose-600 hover:bg-rose-700 text-white shadow-rose-500/30"
                            >
                                <X size={16} className="shrink-0" />
                                <span className="max-w-0 group-hover:max-w-[90px] group-hover:ml-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold transition-[max-width,margin-left] duration-300 ease-in-out">
                                    End session
                                </span>
                            </button>
                            <button
                                onClick={() =>
                                    setIsFullscreen((f: boolean) => !f)
                                }
                                className="group flex items-center h-7 px-2 gap-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all duration-300 ease-in-out"
                            >
                                {isFullscreen ? (
                                    <Minimize2 size={16} className="shrink-0" />
                                ) : (
                                    <Maximize2 size={16} className="shrink-0" />
                                )}
                                <span className="max-w-0 group-hover:max-w-[90px] group-hover:ml-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold transition-[max-width,margin-left] duration-300 ease-in-out">
                                    {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                                </span>
                            </button>
                        </div>
                    </div>
                    <div
                        className={
                            isFullscreen
                                ? "fixed inset-0 z-50 flex flex-col bg-black"
                                : "contents"
                        }
                    >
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
                    {!isFullscreen && (
                        <div className="hidden max-lg:portrait:flex items-center gap-1.5 px-3 py-1 text-[11px] text-slate-400 shrink-0">
                            <Reload size={12} />
                            Rotate your device for a better view
                        </div>
                    )}
                    <div className="w-full px-2 py-1.5">
                        <ClassroomControls
                            screenShareEnabled={true}
                            mutedButTalking={micMutedButTalking}
                            effects={effectsState}
                            onToggleEffect={toggleEffect}
                            blurOn={blurOn}
                            onToggleBlur={toggleBlur}
                            bgImagePath={bgImagePath}
                            onSetBackgroundImage={setBackgroundImage}
                            onLeave={() => startGracefulExit(false)}
                            leaveDisabledReason={
                                recordingActive && queuedTrackTypes.length > 0
                                    ? `Waiting for your ${queuedTrackTypes.join(" & ")} recording to start before you can leave...`
                                    : null
                            }
                        />
                    </div>
                </div>
            </div>

            {isMaximized && (
                <button
                    onClick={() => setIsMaximized(false)}
                    title="Show People / Chat / Polls panel"
                    className="hidden landscape:flex lg:flex items-center justify-center h-9 w-6 rounded-l-lg bg-white dark:bg-slate-900 border border-r-0 border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 shadow-sm shrink-0 self-center -mr-2 z-10"
                >
                    <ChevronLeft size={14} />
                </button>
            )}
            {/* Below `lg` this stacks in normal flow below the whiteboard
                (matching StudentClassroom.tsx) - no more separate drawer;
                People/Chat/Polls are all reachable right there, not just a
                video-tile strip. isMaximized only hides it at lg+, where it's
                reclaiming width beside the board rather than height below it. */}
            <div
                style={{ ["--sidebar-w" as any]: `${sidebarWidth}px` }}
                className={`relative flex-shrink-0 flex flex-col p-2 landscape:pl-0 lg:pl-0 w-full landscape:w-[var(--sidebar-w)] lg:w-[var(--sidebar-w)] min-h-0 ${isMaximized ? "landscape:hidden lg:hidden" : "landscape:flex lg:flex"}`}
            >
                <div
                    onPointerDown={handleSidebarResizeStart}
                    className="hidden landscape:block lg:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 hover:bg-[#F87B1B]/40 dark:hover:bg-[#F87B1B]/30 rounded-full transition-colors"
                    title="Drag to resize"
                />
                <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden min-h-0">
                    <div className="flex-shrink-0 flex border-b border-slate-100 dark:border-slate-800 px-2 pt-2">
                        <button
                            onClick={() => setActiveTab("people")}
                            className={`flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold rounded-t-lg whitespace-nowrap transition-colors border-b-2 ${activeTab === "people" ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                        >
                            <Users size={15} /> <span className="max-lg:landscape:hidden">People</span>
                            {participants.length > 0 && (
                                <span className="ml-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                    {participants.length}
                                </span>
                            )}
                        </button>
                        <button
                            onClick={() => setActiveTab("chat")}
                            className={`relative flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold rounded-t-lg whitespace-nowrap transition-colors border-b-2 ${activeTab === "chat" ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                        >
                            <MessageSquare size={15} /> <span className="max-lg:landscape:hidden">Chat</span>
                            {unreadCount > 0 && (
                                <span className="ml-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                    {unreadCount}
                                </span>
                            )}
                        </button>
                        <button
                            onClick={() => setActiveTab("polls")}
                            className={`relative flex items-center gap-2 px-2 max-lg:landscape:px-1.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold rounded-t-lg whitespace-nowrap transition-colors border-b-2 ${activeTab === "polls" ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                        >
                            <ChartBar size={15} /> <span className="max-lg:landscape:hidden">Polls</span>
                            {openPoll && (
                                <span className="ml-1 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                            )}
                        </button>
                        <button
                            onClick={() => setIsMaximized(true)}
                            title="Minimize panel - more room for the whiteboard"
                            className="hidden landscape:flex lg:flex items-center justify-center h-7 w-7 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 transition-colors shrink-0 ml-auto mt-1 mr-1"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>

                    <div
                        className={`flex-1 min-h-0 bg-slate-50 dark:bg-slate-950 ${activeTab === "people" ? "block relative" : "hidden"}`}
                    >
                        <VerticalVideoLayout
                            pinnedIdentity={pinnedIdentity}
                            onPin={setPinnedIdentity}
                            onProfileClick={(id, role, name) => setSelectedProfile({ id, role, name })}
                            incidents={incidents}
                            renderModerationActions={(participant) => {
                                if (participant.isLocal || !participant.identity.endsWith("-student")) return null;
                                const targetUserId = participant.identity.replace(/-student$/i, "");
                                return (
                                    <ParticipantModerationMenu
                                        classId={classId}
                                        targetUserId={targetUserId}
                                        token={session?.access_token}
                                        participant={participant}
                                    />
                                );
                            }}
                        />
                    </div>

                    <div
                        className={`flex-1 min-h-0 overflow-hidden ${activeTab === "chat" ? "flex flex-col" : "hidden"}`}
                    >
                        <ClassroomChat
                            ref={chatRef}
                            token={session?.access_token}
                            classId={classId}
                            userId={session?.user?.id}
                            userRole="TEACHER"
                            userName={
                                session?.user?.user_metadata?.full_name ||
                                session?.user?.email
                            }
                            sessionId={roomSid}
                            onRecordingEvent={handleRecordingEvent}
                            onPollEvent={handlePollEvent}
                            onShowPollResults={handleShowPollResults}
                        />
                    </div>

                    <div
                        className={`flex-1 min-h-0 overflow-hidden ${activeTab === "polls" ? "flex flex-col" : "hidden"}`}
                    >
                        <PollTeacherPanel
                            openPoll={openPoll}
                            error={pollError}
                            onCreate={(poll) =>
                                chatRef.current?.sendPoll({ type: "POLL_CREATE", ...poll })
                            }
                            onClose={(pollId) =>
                                chatRef.current?.sendPoll({ type: "POLL_CLOSE", pollId })
                            }
                        />
                    </div>
                </div>
            </div>

            <PollLeaderboardModal
                opened={!!pollLeaderboard}
                onClose={() => setPollLeaderboard(null)}
                questionText={pollLeaderboard?.questionText || ""}
                top10={pollLeaderboard?.top10 || []}
                totalSubmissions={pollLeaderboard?.totalSubmissions || 0}
            />

            <UserProfileModal
                userId={selectedProfile?.id || ""}
                opened={!!selectedProfile}
                onClose={() => setSelectedProfile(null)}
                userType={(selectedProfile?.role as any) || "student"}
                initialName={selectedProfile?.name}
            />

            <TabPip pinnedIdentity={pinnedIdentity} onLeave={() => setShowEndModal(true)} />
            </div>
        </>
    );
}
