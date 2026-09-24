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
import { VerticalVideoLayout, isScreenPinKey, identityFromPinKey } from "./classroom/ParticipantTile";
import { shortId } from "@/lib/shortId";
import { TabPip } from "./classroom/TabPip";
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
// Excalidraw's own default hamburger menu (Open/Save/Export/Find on canvas/
// Help/Reset canvas/Excalidraw links/...) opens as a near-full-screen sheet
// on a phone/tablet viewport - meant for a standalone whiteboard app, not a
// read-only classroom view.
//
// Overriding it via a separately `dynamic()`-imported <MainMenu> (each call
// re-invoking `import("@excalidraw/excalidraw")`) silently did NOT work -
// confirmed live against host's identical setup, full default menu still
// rendered. Excalidraw wires MainMenu content through a React-context
// "tunnel" (tunnel-rat) established by <Excalidraw> itself; an empty
// <MainMenu/> also appears to hit its internal no-custom-menu fallback and
// render full defaults anyway. Loading both from the SAME resolved module
// inside one dynamic() factory, and giving MainMenu at least one real item
// (avoids the "empty menu -> use fallback" path), is what actually replaces
// the default with a minimal one.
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
import { UserMultiple1, Comment1, Play, ExpandSquare4, Reload, InfoTriangle, ChevronLeft, ChevronRight } from "@tailgrids/icons";
import { Presentation, ScreenShare } from "@/components/icons/ClassroomIcons";
const Users = (p: any) => <UserMultiple1 {...p} />;
const MessageSquare = (p: any) => <Comment1 {...p} />;
const MonitorPlay = (p: any) => <Play {...p} />;
const Maximize2 = (p: any) => <ExpandSquare4 {...p} />;
const Minimize2 = (p: any) => <ExpandSquare4 {...p} />;

import ClassroomChat, { type ClassroomChatHandle } from "./ClassroomChat";
import PollAttemptModal from "./PollAttemptModal";
import PollLeaderboardModal from "./PollLeaderboardModal";
import ClassroomControls from "./ClassroomControls";
import NetworkDiagnosisButton from "./NetworkDiagnosisButton";
import AudioWaveform from "./AudioWaveform";
import GracefulExitModal, { ExitState } from "./GracefulExitModal";
import PreJoinScreen from "./PreJoinScreen";

const EXIT_TIMEOUT_SEC = 90;

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL)
        return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined")
        return `http://${window.location.hostname}:3101`;
    return "http://localhost:3101";
};

// ParticipantTileItem/VerticalVideoLayout extracted to
// components/classroom/ParticipantTile.tsx (shared with TeacherClassroom.tsx
// - same component, host passes onProfileClick/moderationActions which are
// optional and simply omitted here, matching this app's original behavior
// of a non-clickable, non-moderatable participant name).

export default function StudentClassroom({
    classId,
    session,
    avatarUrl,
    classTitle,
    teacherName,
    recordingMode,
    whiteboardMode,
}: {
    classId: string;
    session: any;
    avatarUrl?: string | null;
    classTitle?: string;
    teacherName?: string;
    // 'client' = the teacher's own browser is capturing/uploading every
    // track - a student's fate is 100% tied to the teacher's tab, so the
    // wait-to-leave gate below is skipped entirely rather than risk hanging
    // on a confirmation that depends on a connection the student can't see.
    recordingMode?: "livekit" | "client" | "economy";
    // 'screenshare' = this class has no student-side whiteboard at all - the
    // teacher's board only ever reaches this student via a real screenshare
    // track. 'whiteboard'/undefined = today's live-synced mirror, unchanged.
    whiteboardMode?: "whiteboard" | "screenshare";
}) {
    const room = useRoomContext();
    const { localParticipant } = room;
    const isScreenshareWhiteboard = whiteboardMode === "screenshare";
    const qualityRef = useRef<Map<string, ConnectionQuality>>(new Map());

    // Asks the teacher to re-broadcast the full current board over the data
    // channel. Used both on initial join and - see handleReconnected below -
    // after a network blip: publishData drops (not queues) whatever the
    // teacher sent while we were disconnected, so without this our canvas
    // would silently stay stale until a full page reload.
    const requestSync = useCallback(() => {
        if (isScreenshareWhiteboard) return;
        try {
            const payload = { type: "REQUEST_SYNC" };
            const encoder = new TextEncoder();
            room.localParticipant.publishData(
                encoder.encode(JSON.stringify(payload)),
                { reliable: true },
            ).catch((err: unknown) => {
                console.error("Failed to request sync:", err);
            });
        } catch (err) {
            console.error("Failed to request sync:", err);
        }
    }, [room, isScreenshareWhiteboard]);

    useEffect(() => {
        installGlobalErrorReporting();
        setDiagnosticsContext(classId, () => session?.access_token);
        return () => setDiagnosticsContext(null, () => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [classId]);

    // Diagnostic-only listeners - the teacher's track going silent (muted,
    // subscription failure) or the room dropping is exactly the "video/audio
    // loss" class of incident that used to require reconstructing what
    // happened from CloudWatch/LiveKit webhooks after the fact. No UI here,
    // purely reported for later diagnosis.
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
        const handleReconnecting = () => {
            reportDiagnostic("ROOM_RECONNECTING", "warning", "LiveKit room reconnecting", undefined, localParticipant.identity);
        };
        const handleReconnected = () => {
            reportDiagnostic("ROOM_RECONNECTED", "info", "LiveKit room reconnected", undefined, localParticipant.identity);
            requestSync();
        };
        const handleDisconnected = (reason: any) => {
            reportDiagnostic("ROOM_DISCONNECTED", "error", "LiveKit room disconnected", { reason }, localParticipant.identity);
        };
        room.on(RoomEvent.TrackMuted, handleTrackMuted);
        room.on(RoomEvent.TrackUnmuted, handleTrackUnmuted);
        room.on(RoomEvent.TrackSubscriptionFailed, handleSubscriptionFailed);
        room.on(RoomEvent.Reconnecting, handleReconnecting);
        room.on(RoomEvent.SignalReconnecting, handleReconnecting);
        room.on(RoomEvent.Reconnected, handleReconnected);
        room.on(RoomEvent.Disconnected, handleDisconnected);
        return () => {
            room.off(RoomEvent.TrackMuted, handleTrackMuted);
            room.off(RoomEvent.TrackUnmuted, handleTrackUnmuted);
            room.off(RoomEvent.TrackSubscriptionFailed, handleSubscriptionFailed);
            room.off(RoomEvent.Reconnecting, handleReconnecting);
            room.off(RoomEvent.SignalReconnecting, handleReconnecting);
            room.off(RoomEvent.Reconnected, handleReconnected);
            room.off(RoomEvent.Disconnected, handleDisconnected);
        };
    }, [room, requestSync]);

    // Join/leave chime for other participants - per-identity cooldown so a
    // flaky connection flapping in/out doesn't turn into a rapid dinging
    // alarm (see CONNECTION_QUALITY_POOR/ROOM_RECONNECTING above - the same
    // instability that causes those).
    const lastSoundAtRef = useRef<Map<string, number>>(new Map());
    useEffect(() => {
        const SOUND_DEBOUNCE_MS = 4000;
        const playSound = (identity: string, type: "join" | "leave") => {
            const now = Date.now();
            const last = lastSoundAtRef.current.get(identity) ?? 0;
            if (now - last < SOUND_DEBOUNCE_MS) return;
            lastSoundAtRef.current.set(identity, now);
            try {
                const audio = new Audio(`/sounds/${type}.wav`);
                audio.volume = 1.0;
                audio.play().catch(() => {});
            } catch {}
        };
        const onJoin = (p: any) => playSound(p.identity, "join");
        const onLeave = (p: any) => playSound(p.identity, "leave");
        room.on(RoomEvent.ParticipantConnected, onJoin);
        room.on(RoomEvent.ParticipantDisconnected, onLeave);
        return () => {
            room.off(RoomEvent.ParticipantConnected, onJoin);
            room.off(RoomEvent.ParticipantDisconnected, onLeave);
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
            } else if (!isDegraded && wasDegraded) {
                reportDiagnostic("CONNECTION_QUALITY_RECOVERED", "info", `Connection quality recovered to ${quality}`, { quality }, identity);
            }
        };
        room.on(RoomEvent.ConnectionQualityChanged, handleQualityChanged);
        return () => {
            room.off(RoomEvent.ConnectionQualityChanged, handleQualityChanged);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [room]);

    const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);
    const historyFetchedRef = useRef(false);

    // Video addon effects (#7 watermark, #1 background blur, #8 webcam PiP on
    // screen-share, #10 live captions) - see @/lib/videoCompositor and
    // TeacherClassroom.tsx's identical wiring (this is a straight port: a
    // student can also turn their camera, and screen-share when the class
    // allows it, on - so they get the same Effects menu, not just the
    // teacher). Off by default; each toggle registers/unregisters a canvas
    // layer, which the compositor's idle-cost guard turns into attach/detach
    // of an actual draw loop (zero cost while every toggle is off).
    const [effectsState, setEffectsState] = useState({
        watermark: false,
        pip: false,
        captions: false,
    });
    const captionTextRef = useRef("");
    const captionsProducerRef = useRef<{ stop: () => void } | null>(null);
    const studentNameRef = useRef(localParticipant.name || "Student");
    studentNameRef.current = localParticipant.name || "Student";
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

    const watermarkDraw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const text = `SRCC · ${studentNameRef.current} · ${new Date().toLocaleTimeString()}`;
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

    // See TeacherClassroom.tsx's identical helper for the full reasoning:
    // LiveKit's ParticipantTile always binds a local <video> to the raw/
    // processor track, blind to the sender-level bypass below, so toggling
    // an effect would otherwise show nothing changing on this student's own
    // screen even though it's already reaching everyone else correctly.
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

    const [roomSid, setRoomSid] = useState<string | null>(null);

    // Pre-join
    const [joined, setJoined] = useState(false);
    const [elapsedSec, setElapsedSec] = useState(0);

    // Exit gate
    const [exitState, setExitState] = useState<ExitState>("IDLE");
    const [countdown, setCountdown] = useState(EXIT_TIMEOUT_SEC);
    const [pendingTracks, setPendingTracks] = useState<string[]>([]);
    const [isClassEnding, setIsClassEnding] = useState(false);
    const [endedByAdmin, setEndedByAdmin] = useState(false);
    const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Incidents
    const [incidents, setIncidents] = useState<string[]>([]);

    // Tracks this participant's own camera/mic that are currently queued for
    // recording but haven't started yet - Leave stays disabled while this is
    // non-empty, so nobody can leave before their own track has even had a turn.
    const [queuedTrackTypes, setQueuedTrackTypes] = useState<string[]>([]);
    // Recording is opt-in (the teacher must press Record). Publishing a track
    // no longer implies it's recorded, so the Leave gate must key off whether
    // recording is genuinely active - otherwise a student in a never-recorded
    // class is told to "wait for recording" forever. Set true on the first
    // recording lifecycle event over the WS (room-broadcast).
    const [recordingActive, setRecordingActive] = useState(false);
    const recordingActiveRef = useRef(false);
    recordingActiveRef.current = recordingActive;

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
            setElapsedSec(0);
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
                        try {
                            const { KrispNoiseFilter, isKrispNoiseFilterSupported } =
                                await import("@livekit/krisp-noise-filter");
                            if (isKrispNoiseFilterSupported()) {
                                const micPub = localParticipant.getTrackPublication(
                                    Track.Source.Microphone,
                                );
                                if (micPub?.track) {
                                    await micPub.track.setProcessor(
                                        KrispNoiseFilter() as any,
                                    );
                                }
                            }
                        } catch (err) {
                            console.error(
                                "[Audio] Krisp noise filter failed to attach:",
                                err,
                            );
                        }
                    } catch (err) {
                        console.error(
                            "[Audio Error] Failed to publish student microphone:",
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
                    } catch (err) {
                        console.error(
                            "[Video Error] Failed to publish student camera:",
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

    // Wires videoCompositor.ts's idle-cost guard to a real bypass attach/
    // detach - see TeacherClassroom.tsx's identical wiring for the full
    // reasoning (cross-realm IntersectionObserver fix for the PiP window,
    // self-heal against LiveKit's own pauseUpstream/resumeUpstream, etc).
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

    // Tab-backgrounding freeze fix - see TeacherClassroom.tsx's identical effect.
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

    // #1 background blur / #1b custom background image - see
    // TeacherClassroom.tsx's identical applyBackgroundProcessor/toggleBlur/
    // setBackgroundImage.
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

    const setBackgroundImage = useCallback(async (path: string) => {
        const turningOff = bgImagePath === path;
        const ok = await applyBackgroundProcessor(
            turningOff ? { mode: "disabled" } : { mode: "virtual-background", imagePath: path },
        );
        if (!ok) return;
        setBgImagePath(turningOff ? null : path);
        if (!turningOff) setBlurOn(false);
    }, [bgImagePath, applyBackgroundProcessor]);

    // See TeacherClassroom.tsx's identical toggleEffect.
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
    // unmount - see TeacherClassroom.tsx's identical effect.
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

    // Elapsed-time ticker for the header's LIVE badge - real wall-clock time
    // since this participant joined, not a fabricated/synced session clock.
    useEffect(() => {
        if (!joined) return;
        const interval = setInterval(() => setElapsedSec((s) => s + 1), 1000);
        return () => clearInterval(interval);
    }, [joined]);

    // Fetch existing recording incidents for this class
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
            // Client/economy-mode recording is captured/uploaded entirely by
            // the teacher's browser - nothing here for this student's own tab
            // to wait on, and waiting anyway would risk hanging forever if the
            // teacher's tab is already gone (economy mode never runs LiveKit
            // Egress for student tracks at all, so all_tracks_confirmed would
            // simply never arrive). Leave immediately, no modal.
            if (recordingMode === "client" || recordingMode === "economy") {
                room.disconnect();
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
            // Recording was never turned on this session - nothing to confirm,
            // so don't hold the student on an all_tracks_confirmed that will
            // never arrive; disconnect right away.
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
        [localParticipant, room, recordingMode],
    );

    const handleRecordingEvent = useCallback(
        (msg: any) => {
            // Any recording lifecycle event means the teacher turned recording
            // on for this session (events are room-broadcast).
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
            if (msg.event === "class_ending") {
                setEndedByAdmin(msg.reason === "admin_terminated");
                startGracefulExit(true);
            }
            if (msg.event === "recording_incident") {
                setIncidents((prev) =>
                    prev.includes(msg.identity)
                        ? prev
                        : [...prev, msg.identity],
                );
            }
        },
        [localParticipant.identity, room, startGracefulExit],
    );

    // Safety net for the "recording_started" WS message above: Redis pub/sub is
    // fire-and-forget with no replay, so a message published during a brief WS
    // disconnect/reconnect (or any transient drop) is gone forever, leaving
    // queuedTrackTypes - and therefore the Leave/End gate - stuck indefinitely
    // even though the track is genuinely recording. Poll the recording-service's
    // own ground truth and reconcile locally whenever we still think something
    // is queued.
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
            e.preventDefault();
            e.returnValue = "";
        };
        if (joined) {
            window.addEventListener("beforeunload", handleBeforeUnload);
            return () =>
                window.removeEventListener("beforeunload", handleBeforeUnload);
        }
    }, [joined, classId, localParticipant, exitState]);

    useEffect(() => {
        const fetchSid = async () => {
            try {
                const sid =
                    typeof room.getSid === "function"
                        ? await room.getSid()
                        : (room as any).sid;
                if (sid) {
                    setRoomSid(sid);
                } else {
                    console.warn("Room SID is not yet available");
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
    // Hides the People/Chat panel entirely on lg+, giving the whiteboard the
    // full width.
    const [isMaximized, setIsMaximized] = useState(false);
    // Draggable width for that same panel on lg+ - mirrors TeacherClassroom's
    // identical pattern.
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

    const [boardEnabled, setBoardEnabled] = useState(true);
    // Content (elements) always mirrors the teacher live - only the VIEWPORT
    // (pan/zoom) can diverge, when the student scrolls/zooms on their own.
    // isFollowingTeacher tracks that divergence so the UI can offer a way
    // back, without ever touching what's actually drawn.
    const [isFollowingTeacher, setIsFollowingTeacher] = useState(true);
    const lastTeacherViewportRef = useRef<{ scrollX: number; scrollY: number; zoom: number } | null>(null);
    // Set right before we programmatically move the student's own canvas (an
    // incoming teacher sync, or the Sync button) so the very next onChange
    // this triggers isn't misread as the student manually panning away again.
    const applyingRemoteUpdateRef = useRef(false);
    const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<"people" | "chat">("people");
    // Screenshare-mode classes have no whiteboard pane to switch away from -
    // the screenshare is the only thing there is to show, always.
    const [localView, setLocalView] = useState<"WHITEBOARD" | "SCREENSHARE">(
        isScreenshareWhiteboard ? "SCREENSHARE" : "WHITEBOARD",
    );
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [forceLandscape, setForceLandscape] = useState(false);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isFullscreen) {
                setIsFullscreen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isFullscreen]);

    // Toggling fullscreen/landscape swaps the whiteboard pane's container
    // dimensions via a CSS class, not a remount - Excalidraw keeps the same
    // scrollX/scrollY (scene coordinates), so the previously-drawn elements
    // can end up outside the new, differently-sized viewport and look like
    // they vanished. Re-fit the camera to the actual content once the CSS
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
    }, [isFullscreen, forceLandscape, excalidrawAPI]);

    const [unreadCount, setUnreadCount] = useState(0);
    const participants = useParticipants();

    useEffect(() => {
        if (activeTab === "chat") setUnreadCount(0);
    }, [activeTab]);

    const chatRef = useRef<ClassroomChatHandle>(null);
    const [openPoll, setOpenPoll] = useState<any>(null);
    const [pollAlreadySubmitted, setPollAlreadySubmitted] = useState(false);
    const [pollSubmitResult, setPollSubmitResult] = useState<{ isCorrect: boolean } | null>(null);
    const [pollError, setPollError] = useState<string | null>(null);
    const [pollLeaderboard, setPollLeaderboard] = useState<{
        questionText: string;
        top10: any[];
        totalSubmissions: number;
        ownRank: { rank: number; isCorrect: boolean; timeTakenMs: number } | null;
    } | null>(null);
    const openPollRef = useRef<any>(null);
    openPollRef.current = openPoll;

    const handlePollEvent = useCallback((payload: any) => {
        if (payload.event === "POLL_CREATED") {
            setOpenPoll(payload.poll);
            setPollAlreadySubmitted(false);
            setPollSubmitResult(null);
            setPollError(null);
        } else if (payload.type === "POLL_SUBMIT_ACK") {
            setPollSubmitResult({ isCorrect: payload.isCorrect });
        } else if (payload.type === "POLL_ERROR") {
            setPollError(payload.error);
            setTimeout(() => setPollError(null), 4000);
        } else if (payload.event === "POLL_YOUR_RESULT") {
            setPollLeaderboard((prev) => ({
                questionText: openPollRef.current?.questionText || prev?.questionText || "",
                top10: prev?.top10 || [],
                totalSubmissions: payload.totalSubmissions,
                ownRank: { rank: payload.rank, isCorrect: payload.isCorrect, timeTakenMs: payload.timeTakenMs },
            }));
        } else if (payload.event === "POLL_CLOSED") {
            setOpenPoll(null);
            setPollLeaderboard((prev) => ({
                questionText: openPollRef.current?.questionText || "",
                top10: payload.top10,
                totalSubmissions: payload.totalSubmissions,
                ownRank: prev?.ownRank || null,
            }));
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
                ownRank: data.ownRank,
            });
        } catch (err) {
            console.error("Failed to fetch poll results:", err);
        }
    }, [session]);

    // Reload resilience - a student refreshing mid-poll should see the attempt
    // modal again (or an "already answered" state) instead of missing it.
    useEffect(() => {
        if (!classId || !session?.access_token) return;
        fetch(`${getApiBaseUrl()}/polls/current/${classId}`, {
            headers: { Authorization: `Bearer ${session.access_token}` },
        })
            .then((res) => res.json())
            .then((data) => {
                if (data.success && data.poll) {
                    setOpenPoll(data.poll);
                    setPollAlreadySubmitted(!!data.alreadySubmitted);
                }
            })
            .catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [classId, session?.access_token]);

    const screenShareTracks = useTracks([Track.Source.ScreenShare]);
    const cameraTracks = useTracks([Track.Source.Camera]);
    const hostCamera = cameraTracks.find((t) =>
        t.participant.identity.includes("-teacher"),
    );

    // localView mirrors the teacher's own choice (VIEW_MODE, handled in
    // handleDataReceived below) rather than guessing from track presence -
    // the manual Whiteboard/Screen Share buttons below still let a student
    // locally override it once a share is live.

    // Elements received (as diffs, not full scenes - see TeacherClassroom.tsx's
    // publishLiveSync) while the tab is hidden get merged into this map by id
    // rather than the previous "keep only the very last message" behavior,
    // which discarded almost everything once each message stopped carrying
    // the full board state.
    const hiddenAccumulatorRef = useRef<Map<string, any>>(new Map());
    const latestFilesRef = useRef<any>(null);

    // `reconcileElements` merges an incoming (possibly partial/out-of-order)
    // remote element list into the local scene by comparing versionNonce per
    // element - the correct way to apply a diff-shaped EXCALIDRAW_SYNC
    // payload instead of blindly replacing the whole scene with it (which
    // would erase everything not included in that particular diff). Loaded
    // lazily via the same dynamic import Excalidraw itself already uses
    // (ssr:false above) - by the time excalidrawAPI exists the package is
    // already in the module cache, so this resolves effectively synchronously.
    const reconcileElementsRef = useRef<any>(null);
    useEffect(() => {
        if (!excalidrawAPI) return;
        import("@excalidraw/excalidraw").then((m) => {
            reconcileElementsRef.current = m.reconcileElements;
        });
    }, [excalidrawAPI]);

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (
                !document.hidden &&
                hiddenAccumulatorRef.current.size > 0 &&
                excalidrawAPI
            ) {
                if (latestFilesRef.current) {
                    hydrateAndAddFiles(latestFilesRef.current);
                    latestFilesRef.current = null;
                }
                const accumulated = Array.from(hiddenAccumulatorRef.current.values());
                hiddenAccumulatorRef.current.clear();
                const reconcile = reconcileElementsRef.current;
                const merged = reconcile
                    ? reconcile(
                          excalidrawAPI.getSceneElements(),
                          accumulated,
                          excalidrawAPI.getAppState(),
                      )
                    : accumulated;
                excalidrawAPI.updateScene({ elements: merged });
            }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () =>
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange,
            );
    }, [excalidrawAPI]);

    useEffect(() => {
        const handleDataReceived = (payload: Uint8Array, participant: any) => {
            try {
                // The host teacher is the only trusted source of whiteboard
                // state - identity is assigned server-side at token-mint time
                // (scheduling-service, "${userId}-teacher") and can't be
                // spoofed by a peer's own client, so this is a real trust
                // boundary, not just a UI nicety. Anything from anyone else
                // (a student's own stray publish, or even an admin sitting
                // in on the class) is ignored outright - it never touches
                // this student's board.
                if (!participant?.identity?.endsWith("-teacher")) return;
                // No whiteboard mirror exists for this class - the teacher's
                // board only ever reaches this student via their screenshare
                // track (rendered below), never these data messages.
                if (isScreenshareWhiteboard) return;

                const decoder = new TextDecoder();
                const message = JSON.parse(decoder.decode(payload));

                if (message.type === "TOGGLE_BOARD") {
                    setBoardEnabled(message.enabled);
                } else if (message.type === "CLEAR_BOARD" && excalidrawAPI) {
                    hiddenAccumulatorRef.current.clear();
                    excalidrawAPI.updateScene({ elements: [] });
                } else if (message.type === "VIEW_MODE") {
                    setLocalView(message.view);
                } else if (
                    message.type === "EXCALIDRAW_SYNC" &&
                    excalidrawAPI
                ) {
                    if (message.viewport) {
                        lastTeacherViewportRef.current = message.viewport;
                    }

                    if (document.hidden) {
                        for (const el of message.elements || []) {
                            hiddenAccumulatorRef.current.set(el.id, el);
                        }
                        if (message.files) latestFilesRef.current = message.files;
                        return;
                    }

                    if (message.files) hydrateAndAddFiles(message.files);

                    // message.elements is a diff (only what changed since the
                    // teacher's last publish), not the full scene - reconcile
                    // merges it into what this student already has instead of
                    // replacing the scene outright, which would otherwise wipe
                    // every element not included in this particular message.
                    const reconcile = reconcileElementsRef.current;
                    const mergedElements = reconcile
                        ? reconcile(
                              excalidrawAPI.getSceneElements(),
                              message.elements,
                              excalidrawAPI.getAppState(),
                          )
                        : message.elements;

                    // Content always mirrors the teacher live - only the
                    // camera (scroll/zoom) is held back once the student has
                    // manually panned away, so new strokes are always in the
                    // data even if currently off-screen for them.
                    const sceneUpdate: any = { elements: mergedElements };
                    if (isFollowingTeacher && message.viewport) {
                        sceneUpdate.appState = {
                            scrollX: message.viewport.scrollX,
                            scrollY: message.viewport.scrollY,
                            zoom: { value: message.viewport.zoom },
                        };
                    }
                    applyingRemoteUpdateRef.current = true;
                    excalidrawAPI.updateScene(sceneUpdate);
                    setTimeout(() => {
                        applyingRemoteUpdateRef.current = false;
                    }, 0);
                }
            } catch (err) {}
        };
        room.on(RoomEvent.DataReceived, handleDataReceived);
        return () => {
            room.off(RoomEvent.DataReceived, handleDataReceived);
        };
    }, [room, excalidrawAPI, isFollowingTeacher]);

    // Counterpart to TeacherClassroom.tsx's uploadAndRelayFiles/
    // hydrateAndAddFiles pair -- the student side never uploads whiteboard
    // images (read-only board), only ever needs to turn a `{ s3Path }`-only
    // history entry back into a real dataURL Excalidraw can render. A file
    // that already carries a dataURL (live peer sync always does) is added
    // as-is.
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

    useEffect(() => {
        // Guarded to fire exactly once per join - see the identical comment in
        // TeacherClassroom.tsx: `session` changes reference on every background
        // token refresh, and without this guard each refresh replayed history
        // and stomped whatever's currently on the student's canvas.
        if (historyFetchedRef.current) return;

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
                    // Reconstruct from keyframe(s) + diffs - see the identical comment
                    // in TeacherClassroom.tsx's fetchWhiteboardHistory. An EXCALIDRAW_DIFF
                    // row only carries the elements that changed since the previous
                    // persisted row; applying it via a plain scene replace (what this
                    // used to do for every row, diff or not) would wipe out everything
                    // else on the board.
                    let sceneMap = new Map<string, any>();
                    let latestViewport: any = null;
                    const pendingFiles: any[] = [];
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
                            } else if (payload.type === "VIEW_MODE") {
                                setLocalView(payload.view);
                                return;
                            } else {
                                return;
                            }
                            if (payload.files && payload.files.length > 0) {
                                pendingFiles.push(...payload.files);
                            }
                            if (payload.viewport) latestViewport = payload.viewport;
                        } catch (e) {}
                    });
                    await hydrateAndAddFiles(pendingFiles);
                    const sceneUpdate: any = { elements: Array.from(sceneMap.values()) };
                    if (latestViewport) {
                        lastTeacherViewportRef.current = latestViewport;
                        sceneUpdate.appState = {
                            scrollX: latestViewport.scrollX,
                            scrollY: latestViewport.scrollY,
                            zoom: { value: latestViewport.zoom },
                        };
                    }
                    excalidrawAPI.updateScene(sceneUpdate);
                }
            } catch (err) {
                console.error("Failed to load historic drawing:", err);
            }
        };

        if (!excalidrawAPI) return;
        historyFetchedRef.current = true;

        fetchWhiteboardHistory().then(() => {
            if (room.state === "connected" || (room.state as any) === 2) {
                requestSync();
            } else {
                room.once(RoomEvent.Connected, requestSync);
            }
        });
    }, [excalidrawAPI, room, classId, session, roomSid, requestSync]);

    let OverlayContent = null;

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
                        pinnedTrack.participant.identity}{" "}
                    <span className="opacity-70 font-mono">
                        [{shortId((pinnedTrack.participant.identity || "").replace(/-(teacher|student|admin)$/i, ""))}]
                    </span>
                </div>
                <button
                    onClick={() => setPinnedIdentity(null)}
                    className="absolute top-3 right-3 bg-black/60 text-white text-xs font-semibold px-2.5 py-1 rounded-full hover:bg-black/80 transition-all"
                >
                    Unpin
                </button>
            </div>
        );
    } else if (localView === "SCREENSHARE" && screenShareTracks.length > 0) {
        OverlayContent = (
            <div className="absolute inset-0 z-10 bg-black overflow-hidden">
                <ParticipantTile
                    trackRef={screenShareTracks[0]}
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
        <div className="fw-canvas-pane flex-grow relative overflow-hidden bg-slate-950">
            {/* See TeacherClassroom.tsx's identical comment - the Tailwind
                arbitrary-selector version wasn't picked up by the JIT
                scanner, so a plain <style> tag instead. */}
            <style>{`
                @media (max-width: 1023px) {
                    .App-toolbar { display: none !important; }
                }
            `}</style>
            {/* Excalidraw stays mounted at all times - toggling `boardEnabled` only
                hides it visually (visibility, not unmount) so its internal element
                state survives a hide/show cycle instead of remounting blank.
                Screenshare-mode classes have no student-side whiteboard at all -
                this student only ever sees the teacher's board via their
                screenshare track (OverlayContent below), so nothing here mounts. */}
            {!isScreenshareWhiteboard && (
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
                        UIOptions={{
                            canvasActions: {
                                loadScene: false,
                                export: false,
                                saveAsImage: false,
                                saveToActiveFile: false,
                                clearCanvas: false,
                                changeViewBackgroundColor: false,
                            },
                        }}
                        // Uncontrolled on purpose - see TeacherClassroom.tsx's
                        // identical comment. `initialData` seeds the starting
                        // theme once; a controlled `theme` prop would stomp the
                        // student's own light/dark pick back on every re-render.
                        initialData={{ appState: { viewModeEnabled: true, theme: colorScheme as any, gridModeEnabled: true } }}
                        onChange={(elements: any, appState: any) => {
                            // view-only mode blocks drawing, not panning/zooming - a
                            // student can still move their own camera around the
                            // shared canvas. Nothing here is ever published anywhere;
                            // this purely decides whether THIS student's view still
                            // matches the teacher's, for the Sync button below.
                            if (applyingRemoteUpdateRef.current) return;
                            const teacherViewport = lastTeacherViewportRef.current;
                            if (!teacherViewport) return;
                            const EPSILON = 0.5;
                            const diverged =
                                Math.abs(appState.scrollX - teacherViewport.scrollX) > EPSILON ||
                                Math.abs(appState.scrollY - teacherViewport.scrollY) > EPSILON ||
                                Math.abs((appState.zoom?.value ?? 1) - teacherViewport.zoom) > 0.01;
                            if (diverged && isFollowingTeacher) {
                                setIsFollowingTeacher(false);
                            }
                        }}
                    />
                    {!isFollowingTeacher && (
                        <button
                            onClick={() => {
                                const teacherViewport = lastTeacherViewportRef.current;
                                if (!teacherViewport || !excalidrawAPI) return;
                                applyingRemoteUpdateRef.current = true;
                                excalidrawAPI.updateScene({
                                    appState: {
                                        scrollX: teacherViewport.scrollX,
                                        scrollY: teacherViewport.scrollY,
                                        zoom: { value: teacherViewport.zoom },
                                    },
                                });
                                setTimeout(() => {
                                    applyingRemoteUpdateRef.current = false;
                                }, 0);
                                setIsFollowingTeacher(true);
                            }}
                            className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2.5 bg-[#F87B1B] hover:bg-[#E06A0F] text-white text-sm font-semibold rounded-full shadow-lg shadow-[#F87B1B]/25 transition-all active:scale-95"
                        >
                            <MonitorPlay size={16} />
                            Sync with Teacher
                        </button>
                    )}
            </div>
            )}
            {!isScreenshareWhiteboard && !boardEnabled && (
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
                                <p>No active presentation</p>
                            </div>
                        </div>
                    )}
                </div>
            )}
            {isScreenshareWhiteboard && screenShareTracks.length === 0 && (
                <div className="absolute inset-0 z-0 flex items-center justify-center text-slate-400 bg-slate-950">
                    <div className="text-center">
                        <ScreenShare
                            size={48}
                            className="mx-auto mb-4 opacity-50"
                        />
                        <p>Waiting for teacher&apos;s screen</p>
                    </div>
                </div>
            )}
            {OverlayContent}
        </div>
    );

    if (!joined) {
        const displayName =
            session?.user?.user_metadata?.full_name ||
            session?.user?.email ||
            "Student";
        return (
            <PreJoinScreen
                displayName={displayName}
                role="STUDENT"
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
            />
            <div className={`flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 bg-[#f3f7fb] dark:bg-slate-950 ${forceLandscape ? "fixed inset-0 z-50 h-[100dvh]" : "h-[100dvh] pt-16 max-lg:landscape:pt-0"}`}>
            <div className={`flex flex-grow min-h-0 ${forceLandscape ? "flex-row" : "flex-col landscape:flex-row lg:flex-row"}`}>
            {/* Portrait phone: capped to a ~16:9-plus-a-bit box, same as before
                this session's "give the whiteboard more room" pass briefly
                blew it out to full height - that regressed the People/Chat
                panel below it (the "tracks") from its rightful space. Actual
                device landscape (not just the explicit forceLandscape
                fullscreen-rotate button) now also fills the space, matching
                lg+/tablet. */}
            <div className={`flex flex-col relative min-h-0 ${forceLandscape ? "flex-grow p-2 sm:p-4" : "w-full max-lg:portrait:h-[62vh] max-lg:landscape:flex-grow lg:h-auto lg:flex-grow p-0 lg:p-4 shrink-0 landscape:shrink lg:shrink"}`}>
                    <div className={`bg-white dark:bg-slate-900 shadow-sm flex-grow relative overflow-hidden flex flex-col ${forceLandscape ? "rounded-xl lg:rounded-3xl border border-slate-100 dark:border-slate-800" : "rounded-none lg:rounded-3xl border-b lg:border border-slate-100 dark:border-slate-800"}`}>

                        <div className="px-2 py-1.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center gap-2 bg-slate-50/50 dark:bg-slate-900/50 lg:pl-4 shrink-0 flex-wrap">
                            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
                                {!forceLandscape && (
                                    <div className="min-w-0 flex items-center gap-1.5">
                                        <h1 className="font-bold text-xs sm:text-sm truncate max-w-[140px] sm:max-w-[220px]" title={teacherName ? `${classTitle} - Teacher: ${teacherName}` : classTitle}>
                                            {classTitle}
                                        </h1>
                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 dark:text-red-400 shrink-0">
                                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                            LIVE
                                        </span>
                                        <span className="hidden sm:inline font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                            {String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:{String(elapsedSec % 60).padStart(2, "0")}
                                        </span>
                                        <NetworkDiagnosisButton authToken={session?.access_token} compact />
                                    </div>
                                )}
                                {forceLandscape && (
                                    <h1 className="font-bold text-sm sm:text-base shrink-0 truncate max-w-[220px]" title={classTitle}>
                                        {classTitle}
                                    </h1>
                                )}

                                {!isScreenshareWhiteboard && screenShareTracks.length > 0 && (
                                    <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                                        <button
                                            onClick={() =>
                                                setLocalView("WHITEBOARD")
                                            }
                                            className={`text-[10px] sm:text-xs font-semibold px-2 sm:px-3 py-1 rounded-md transition-colors ${localView === "WHITEBOARD" ? "bg-white dark:bg-slate-700 shadow-sm" : "text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                                        >
                                            Whiteboard
                                        </button>
                                        <button
                                            onClick={() =>
                                                setLocalView("SCREENSHARE")
                                            }
                                            className={`text-[10px] sm:text-xs font-semibold px-2 sm:px-3 py-1 rounded-md transition-colors ${localView === "SCREENSHARE" ? "bg-white dark:bg-slate-700 shadow-sm" : "text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                                        >
                                            Screen Share
                                        </button>
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center gap-1 sm:gap-2">
                                <button
                                    onClick={() => {
                                        if (!forceLandscape && document.documentElement.requestFullscreen) {
                                            document.documentElement.requestFullscreen().catch(()=>{});
                                            if (window.screen && window.screen.orientation && (window.screen.orientation as any).lock) {
                                                (window.screen.orientation as any).lock("landscape").catch(()=>{});
                                            }
                                        } else if (forceLandscape && document.exitFullscreen) {
                                            document.exitFullscreen().catch(()=>{});
                                            if (window.screen && window.screen.orientation && (window.screen.orientation as any).unlock) {
                                                (window.screen.orientation as any).unlock();
                                            }
                                        }
                                        setForceLandscape(!forceLandscape);
                                    }}
                                    className={`p-1.5 sm:px-2.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 lg:hidden transition-transform`}
                                    title={forceLandscape ? "Exit landscape mode" : "Rotate to landscape mode"}
                                >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                                        <path d="M3 3v5h5" />
                                    </svg>
                                </button>
                                <button
                                    onClick={() => setIsFullscreen((f) => !f)}
                                    title={
                                        isFullscreen
                                            ? "Exit fullscreen"
                                            : "Fullscreen"
                                    }
                                    className="flex items-center gap-1 px-2 py-1.5 sm:px-2.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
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
                                ? "fixed inset-0 z-50 bg-black flex flex-col"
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
                    {!isFullscreen && !forceLandscape && (
                        <div className="hidden max-lg:portrait:flex items-center justify-center gap-1.5 py-1 text-[11px] text-slate-400 shrink-0">
                            <Reload size={12} />
                            Rotate your device for a better view
                        </div>
                    )}
                    <div className="w-full px-2 sm:px-4 py-1.5 sm:py-2 shrink-0">
                        <ClassroomControls
                            onLeave={() => startGracefulExit(false)}
                            leaveDisabledReason={
                                recordingActive && queuedTrackTypes.length > 0
                                    ? `Waiting for your ${queuedTrackTypes.join(" & ")} recording to start before you can leave...`
                                    : null
                            }
                            effects={effectsState}
                            onToggleEffect={toggleEffect}
                            blurOn={blurOn}
                            onToggleBlur={toggleBlur}
                            bgImagePath={bgImagePath}
                            onSetBackgroundImage={setBackgroundImage}
                        />
                    </div>
                </div>
            </div>

            {isMaximized && !forceLandscape && (
                <button
                    onClick={() => setIsMaximized(false)}
                    title="Show People / Chat panel"
                    className="hidden landscape:flex lg:flex items-center justify-center h-9 w-6 rounded-l-lg bg-white dark:bg-slate-900 border border-r-0 border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 shadow-sm shrink-0 self-center -mr-2 z-10"
                >
                    <ChevronLeft size={14} />
                </button>
            )}
            <div
                style={{ ["--sidebar-w" as any]: `${sidebarWidth}px` }}
                className={`relative ${forceLandscape ? "w-[280px] sm:w-[320px] p-2 sm:p-4 pl-0 lg:flex-none" : "flex-1 w-full landscape:flex-none landscape:w-[var(--sidebar-w)] lg:flex-none lg:w-[var(--sidebar-w)] p-0 landscape:p-2 landscape:pl-0 lg:p-4 lg:pl-0"} flex-shrink-0 flex flex-col transition-all ${isMaximized && !forceLandscape ? "flex landscape:hidden lg:hidden" : "flex"} min-h-0`}
            >
                {!forceLandscape && (
                    <div
                        onPointerDown={handleSidebarResizeStart}
                        className="hidden landscape:block lg:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-10 hover:bg-[#F87B1B]/40 dark:hover:bg-[#F87B1B]/30 rounded-full transition-colors"
                        title="Drag to resize"
                    />
                )}
                <div className={`flex-1 flex flex-col bg-white dark:bg-slate-900 shadow-sm overflow-hidden min-h-0 ${forceLandscape ? "rounded-xl lg:rounded-3xl border border-slate-100 dark:border-slate-800" : "rounded-none border-t lg:border border-slate-100 dark:border-slate-800 lg:rounded-3xl lg:border-t"}`}>
                    <div className="flex-shrink-0 flex border-b border-slate-100 dark:border-slate-800 px-2 pt-2">
                        <button
                            onClick={() => setActiveTab("people")}
                            className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 text-[10px] sm:text-xs font-bold sm:font-semibold whitespace-nowrap rounded-t-lg transition-colors border-b-2 ${activeTab === "people" ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                        >
                            <Users size={13} className="sm:w-[14px] sm:h-[14px]" /> People
                            {participants.length > 0 && (
                                <span className="ml-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[8px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                    {participants.length}
                                </span>
                            )}
                        </button>
                        <button
                            onClick={() => setActiveTab("chat")}
                            className={`relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 text-[10px] sm:text-xs font-bold sm:font-semibold whitespace-nowrap rounded-t-lg transition-colors border-b-2 ${activeTab === "chat" ? "border-[#F87B1B] text-[#F87B1B]" : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400"}`}
                        >
                            <MessageSquare size={13} className="sm:w-[14px] sm:h-[14px]" /> Chat
                            {unreadCount > 0 && (
                                <span className="ml-1 bg-red-500 text-white text-[8px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                    {unreadCount}
                                </span>
                            )}
                        </button>
                        {!forceLandscape && (
                            <button
                                onClick={() => setIsMaximized(true)}
                                title="Minimize panel - more room for the whiteboard"
                                className="hidden landscape:flex lg:flex items-center justify-center h-7 w-7 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 transition-colors shrink-0 ml-auto mt-1 mr-1"
                            >
                                <ChevronRight size={16} />
                            </button>
                        )}
                    </div>

                    <div
                        className={`flex-1 min-h-0 bg-slate-50 dark:bg-slate-950 ${activeTab === "people" ? "block relative" : "hidden"}`}
                    >
                        <VerticalVideoLayout
                            pinnedIdentity={pinnedIdentity}
                            onPin={setPinnedIdentity}
                            incidents={incidents}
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
                            userRole="STUDENT"
                            userName={
                                session?.user?.user_metadata?.full_name ||
                                session?.user?.email
                            }
                            sessionId={roomSid}
                            onNewMessage={() => {
                                if (activeTab !== "chat")
                                    setUnreadCount((c) => c + 1);
                            }}
                            onRecordingEvent={handleRecordingEvent}
                            onPollEvent={handlePollEvent}
                            onShowPollResults={handleShowPollResults}
                        />
                    </div>
                </div>
            </div>
            </div>

            <PollAttemptModal
                poll={openPoll}
                alreadySubmitted={pollAlreadySubmitted}
                error={pollError}
                submitted={pollSubmitResult}
                onSubmit={(answer) =>
                    chatRef.current?.sendPoll({ type: "POLL_SUBMIT", pollId: openPoll?.id, answer })
                }
                onClose={() => setOpenPoll(null)}
            />
            <PollLeaderboardModal
                opened={!!pollLeaderboard}
                onClose={() => setPollLeaderboard(null)}
                questionText={pollLeaderboard?.questionText || ""}
                top10={pollLeaderboard?.top10 || []}
                totalSubmissions={pollLeaderboard?.totalSubmissions || 0}
                ownRank={
                    pollLeaderboard?.ownRank
                        ? { ...pollLeaderboard.ownRank, name: "You" }
                        : null
                }
            />

            <TabPip pinnedIdentity={pinnedIdentity} onLeave={() => startGracefulExit(false)} />
            </div>
        </>
    );
}
