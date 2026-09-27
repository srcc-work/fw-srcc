"use client";

import React, { useState, useEffect, useCallback, useRef, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    LiveKitRoom,
    RoomAudioRenderer,
    useRoomContext,
    useTracks,
    useLocalParticipant,
    ParticipantTile,
} from "@livekit/components-react";
import { RoomEvent, Track, TrackEvent } from "livekit-client";
import { setDiagnosticsContext, installGlobalErrorReporting, reportDiagnostic } from "@/lib/diagnostics";
import "@livekit/components-styles";
import dynamic from "next/dynamic";
// See host/learn's identical comment: two separately dynamic()-imported
// Excalidraw/MainMenu did NOT actually override the default menu (confirmed
// live) - Excalidraw's MainMenu content goes through a context "tunnel" that
// an empty override falls back to defaults on. Resolving both from one
// module inside a single dynamic() factory, with MainMenu given at least one
// real item, is what actually replaces the default full-screen-on-mobile
// menu with a minimal one.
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
import { ClassroomGate, gateBtnPrimary, gateBtnSecondary, gateBtnGhost } from "@/components/classroom/ClassroomGate";
import { useColorScheme as useMantineColorScheme, ForcedColorScheme } from "@/theme/ColorSchemeProvider";
import { Switch } from "@/components/ui/FormFields";
import { useDismissable } from "@/hooks/useDismissable";
import { colors } from "@/theme/tokens";
import { ArrowLeft, UserMultiple1, Comment1, Microphone1, Video, InfoTriangle, SparkleFill, Check, DashboardSquare1, ArrowDownward, ArrowUpward } from "@tailgrids/icons";
import { IconLoader2, IconPhoneOff, IconPresentation, IconMicrophoneOff, IconVideoOff, IconScreenShare, IconScreenShareOff, IconArrowsMaximize, IconArrowsMinimize } from "@tabler/icons-react";
const Loader2 = (p: any) => <IconLoader2 {...p} />;
const Users = (p: any) => <UserMultiple1 {...p} />;
const MessageSquare = (p: any) => <Comment1 {...p} />;
const Presentation = (p: any) => <IconPresentation {...p} />;
const Mic = (p: any) => <Microphone1 {...p} />;
const MicOff = (p: any) => <IconMicrophoneOff {...p} />;
const VideoOff = (p: any) => <IconVideoOff {...p} />;
const Monitor = (p: any) => <IconScreenShare {...p} />;
const MonitorOff = (p: any) => <IconScreenShareOff {...p} />;
const AlertTriangle = (p: any) => <InfoTriangle {...p} />;
const Sparkles = (p: any) => <SparkleFill {...p} />;
import { supabase, getApiBaseUrl, getWsBaseUrl, getLoginUrl } from "@/lib/portal";
import Navbar from "@/components/Navbar";
import { VerticalVideoLayout, isScreenPinKey, identityFromPinKey } from "@/components/classroom/ParticipantTile";
import { TabPip } from "@/components/classroom/TabPip";
import ClassroomShell from "@/components/classroom/ClassroomShell";
import ClassroomChat from "@/components/ClassroomChat";
import PollLeaderboardModal from "@/components/PollLeaderboardModal";
import { BarChart2 } from "@tailgrids/icons";
const ChartBar = (p: any) => <BarChart2 {...p} />;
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

const LOW_BANDWIDTH_STORAGE_KEY = "srcc-low-bandwidth-mode";
// Mirrors clientRecorder.ts's DEFAULT_VIDEO_BITRATE_BPS (2.5Mbps target) /
// MIN_VIDEO_BITRATE_BPS (0.4Mbps floor) - "recommended" is comfortable
// headroom above the default video target, "minimum" is a bit above the
// hard floor clientRecorder itself will already adapt down to.
const RECOMMENDED_MBPS = 2.5;
const MINIMUM_MBPS = 0.6;
const UPLOAD_TEST_BYTES = 1 * 1024 * 1024;

function speedVerdict(mbps: number | null): { label: string; color: string } {
    if (mbps === null) return { label: "Unknown", color: "#64748B" };
    if (mbps >= RECOMMENDED_MBPS) return { label: "Good", color: "#059669" };
    if (mbps >= MINIMUM_MBPS) return { label: "OK - may drop quality", color: "#F59E0B" };
    return { label: "Too slow for smooth video", color: colors.danger };
}

function ObserverRoom({
    classId,
    classTitle,
    session,
    onLeave,
    whiteboardMode,
}: {
    classId: string;
    classTitle: string;
    session: any;
    onLeave: () => void;
    whiteboardMode?: "whiteboard" | "screenshare";
}) {
    const isScreenshareWhiteboard = whiteboardMode === "screenshare";
    const room = useRoomContext();
    const { colorScheme } = useMantineColorScheme();
    const { localParticipant } = useLocalParticipant();

    // Asks the teacher to re-broadcast the full current board over the data
    // channel - used on initial join and again after a network blip (see
    // handleReconnected below), since publishData drops rather than queues
    // whatever the teacher sent while this observer was disconnected.
    const requestSync = useCallback(() => {
        if (isScreenshareWhiteboard) return;
        try {
            const payload = { type: "REQUEST_SYNC" };
            const encoder = new TextEncoder();
            room.localParticipant.publishData(encoder.encode(JSON.stringify(payload)), {
                reliable: true,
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

    // Diagnostic-only listeners, same as the teacher/student
    // classrooms - no UI here, purely reported for later diagnosis.
    useEffect(() => {
        const handleTrackMuted = (pub: any, participant: any) => {
            if (participant.identity === localParticipant.identity) return;
            reportDiagnostic("TRACK_MUTED", "warning", `${pub.source} muted`, { source: pub.source }, participant.identity);
        };
        const handleTrackUnmuted = (pub: any, participant: any) => {
            if (participant.identity === localParticipant.identity) return;
            reportDiagnostic("TRACK_UNMUTED", "info", `${pub.source} unmuted`, { source: pub.source }, participant.identity);
        };
        const handleReconnecting = () => reportDiagnostic("ROOM_RECONNECTING", "warning", "LiveKit room reconnecting", undefined, localParticipant.identity);
        const handleReconnected = () => {
            reportDiagnostic("ROOM_RECONNECTED", "info", "LiveKit room reconnected", undefined, localParticipant.identity);
            requestSync();
        };
        const handleDisconnected = (reason: any) => reportDiagnostic("ROOM_DISCONNECTED", "error", "LiveKit room disconnected", { reason }, localParticipant.identity);
        room.on(RoomEvent.TrackMuted, handleTrackMuted);
        room.on(RoomEvent.TrackUnmuted, handleTrackUnmuted);
        room.on(RoomEvent.Reconnecting, handleReconnecting);
        room.on(RoomEvent.SignalReconnecting, handleReconnecting);
        room.on(RoomEvent.Reconnected, handleReconnected);
        room.on(RoomEvent.Disconnected, handleDisconnected);
        return () => {
            room.off(RoomEvent.TrackMuted, handleTrackMuted);
            room.off(RoomEvent.TrackUnmuted, handleTrackUnmuted);
            room.off(RoomEvent.Reconnecting, handleReconnecting);
            room.off(RoomEvent.SignalReconnecting, handleReconnecting);
            room.off(RoomEvent.Reconnected, handleReconnected);
            room.off(RoomEvent.Disconnected, handleDisconnected);
        };
    }, [room, localParticipant, requestSync]);

    const [pinnedIdentity, setPinnedIdentity] = useState<string | null>(null);
    const [roomSid, setRoomSid] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<"people" | "chat">("people");
    // Floating People/Chat card (bottom sheet on phones). Closed by default on
    // small screens so it never covers the stage on first paint.
    const [panelOpen, setPanelOpen] = useState(false);
    useEffect(() => {
        if (window.matchMedia("(min-width: 1024px)").matches) setPanelOpen(true);
    }, []);
    // Real browser Fullscreen API, synced via fullscreenchange.
    const [isFullscreen, setIsFullscreen] = useState(false);
    useEffect(() => {
        const sync = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener("fullscreenchange", sync);
        return () => document.removeEventListener("fullscreenchange", sync);
    }, []);
    const toggleFullscreen = useCallback(() => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen().catch(() => {});
    }, []);
    const [unreadCount, setUnreadCount] = useState(0);
    const [excalidrawAPI, setExcalidrawAPI] = useState<any>(null);
    const [boardEnabled, setBoardEnabled] = useState(true);
    // Diffs received while hidden are merged by id (not "keep only the last
    // message") - see StudentClassroom.tsx's identical comment.
    const hiddenAccumulatorRef = useRef<Map<string, any>>(new Map());
    const reconcileElementsRef = useRef<any>(null);
    const historyFetchedRef = useRef(false);

    // Video addon effects (#7 watermark, #1 background blur, #8 webcam PiP on
    // screen-share, #10 live captions) - see @/lib/videoCompositor and
    // TeacherClassroom.tsx's identical wiring. An observing admin can also
    // turn their camera/screen-share on (see the mic/cam/screen buttons
    // below), so they get the same Effects menu. Off by default.
    const [effectsState, setEffectsState] = useState({
        watermark: false,
        pip: false,
        captions: false,
    });
    const captionTextRef = useRef("");
    const captionsProducerRef = useRef<{ stop: () => void } | null>(null);
    const adminNameRef = useRef(session?.user?.user_metadata?.full_name || "Admin");
    adminNameRef.current = session?.user?.user_metadata?.full_name || "Admin";
    const cameraCompositorDriverRef = useRef<CompositorDriver | null>(null);
    const screenCompositorDriverRef = useRef<CompositorDriver | null>(null);
    const cameraCompositorOutputTrackRef = useRef<MediaStreamTrack | null>(null);
    const screenCompositorOutputTrackRef = useRef<MediaStreamTrack | null>(null);
    // #1 background blur - track.setProcessor()-based (like Krisp); see
    // toggleBlur below for why it can't just be another compositor layer.
    const [blurOn, setBlurOn] = useState(false);

    const watermarkDraw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
        const text = `SRCC · ${adminNameRef.current} · ${new Date().toLocaleTimeString()}`;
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
    // processor track, blind to the sender-level bypass below.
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

    const [micOn, setMicOn] = useState(false);
    const [camOn, setCamOn] = useState(false);
    const [screenOn, setScreenOn] = useState(false);
    const [terminating, setTerminating] = useState(false);
    const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);
    const [classEndingNotice, setClassEndingNotice] = useState<string | null>(null);
    const [openPoll, setOpenPoll] = useState<any>(null);
    const [pollLeaderboard, setPollLeaderboard] = useState<{
        questionText: string;
        top10: any[];
        totalSubmissions: number;
    } | null>(null);
    const openPollRef = useRef<any>(null);
    openPollRef.current = openPoll;

    const handlePollEvent = useCallback((payload: any) => {
        if (payload.event === "POLL_CREATED") {
            setOpenPoll(payload.poll);
        } else if (payload.event === "POLL_CLOSED") {
            setOpenPoll(null);
            setPollLeaderboard({
                questionText: openPollRef.current?.questionText || "",
                top10: payload.top10,
                totalSubmissions: payload.totalSubmissions,
            });
        }
    }, []);

    useEffect(() => {
        setMicOn(localParticipant.isMicrophoneEnabled);
        setCamOn(localParticipant.isCameraEnabled);
    }, [localParticipant.isMicrophoneEnabled, localParticipant.isCameraEnabled]);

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

    // #1 background blur - see TeacherClassroom.tsx's identical toggleBlur.
    const toggleBlur = useCallback(async () => {
        const pub = localParticipant.getTrackPublication(Track.Source.Camera);
        if (!pub?.track) return;
        const turningOn = !blurOn;
        try {
            if (turningOn) {
                const { BackgroundProcessor } = await import("@livekit/track-processors");
                await pub.track.setProcessor(
                    BackgroundProcessor({ mode: "background-blur", blurRadius: 10 }) as any,
                );
            } else {
                await pub.track.stopProcessor();
            }
        } catch (err) {
            console.error("[Video] background blur failed to toggle:", err);
            return;
        }
        setBlurOn(turningOn);
        const freshTrack = pub.track.mediaStreamTrack;
        setCameraSourceTrack(freshTrack ?? null);
        if (cameraCompositorDriverRef.current && freshTrack) {
            await cameraCompositorDriverRef.current.restart(freshTrack);
            await pub.track.sender?.replaceTrack(cameraCompositorDriverRef.current.outputTrack);
            syncLocalPreviewElements(pub, cameraCompositorDriverRef.current.outputTrack);
        }
    }, [localParticipant, blurOn]);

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

    // Network diagnosis + low-bandwidth mode - same as ClassroomControls.tsx
    // on host/learn. Real client-timed throughput measurement against
    // chat-webhook-service's /classroom/network-test/* endpoints.
    const cameraTracksForBandwidth = useTracks([Track.Source.Camera]);
    const screenTracksForBandwidth = useTracks([Track.Source.ScreenShare]);
    const [netOpen, setNetOpen] = useState(false);
    const [netTesting, setNetTesting] = useState(false);
    const [downMbps, setDownMbps] = useState<number | null>(null);
    const [upMbps, setUpMbps] = useState<number | null>(null);
    const [lowBandwidth, setLowBandwidth] = useState(false);
    const [effectsMenuOpen, setEffectsMenuOpen] = useState(false);
    const effectsMenuRef = useDismissable<HTMLDivElement>(() => setEffectsMenuOpen(false));
    const netMenuRef = useDismissable<HTMLDivElement>(() => setNetOpen(false));

    useEffect(() => {
        try {
            setLowBandwidth(localStorage.getItem(LOW_BANDWIDTH_STORAGE_KEY) === "1");
        } catch {
            // ignore -- localStorage unavailable (private mode, etc)
        }
    }, []);

    useEffect(() => {
        if (!lowBandwidth) return;
        localParticipant.setCameraEnabled(false).catch(() => {});
        localParticipant.setScreenShareEnabled(false).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lowBandwidth]);

    useEffect(() => {
        if (!lowBandwidth) return;
        for (const t of [...cameraTracksForBandwidth, ...screenTracksForBandwidth]) {
            if (t.participant.isLocal) continue;
            try {
                (t.publication as any)?.setSubscribed?.(false);
            } catch {
                // ignore
            }
        }
    }, [lowBandwidth, cameraTracksForBandwidth, screenTracksForBandwidth]);

    const toggleLowBandwidth = (on: boolean) => {
        setLowBandwidth(on);
        try {
            localStorage.setItem(LOW_BANDWIDTH_STORAGE_KEY, on ? "1" : "0");
        } catch {
            // ignore
        }
        if (!on) {
            for (const t of [...cameraTracksForBandwidth, ...screenTracksForBandwidth]) {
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
        const headers: Record<string, string> = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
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
    }, [session]);

    const handleTerminate = async () => {
        setTerminating(true);
        try {
            await fetch(`${getApiBaseUrl()}/admin/classes/${classId}/terminate`, {
                method: "POST",
                headers: { Authorization: `Bearer ${session?.access_token}` },
            });
        } catch (err) {
            console.error("Failed to terminate class:", err);
        } finally {
            setTerminating(false);
            setShowTerminateConfirm(false);
        }
    };

    const cameraTracks = useTracks([Track.Source.Camera]);
    const hostCamera = cameraTracks.find((t) =>
        t.participant.identity.includes("-teacher"),
    );
    const teacherScreenTrack = screenTracksForBandwidth.find((t) =>
        t.participant.identity.includes("-teacher"),
    );

    // Mirrors TeacherClassroom.tsx's identical pin-overlay logic - a pin key
    // is either a bare identity (camera) or `${identity}::screen`.
    const pinnedTrack = pinnedIdentity
        ? isScreenPinKey(pinnedIdentity)
            ? (screenTracksForBandwidth.find(
                  (t) => t.participant.identity === identityFromPinKey(pinnedIdentity),
              ) ?? null)
            : (cameraTracks.find(
                  (t) => t.participant.identity === pinnedIdentity,
              ) ?? null)
        : null;

    useEffect(() => {
        if (panelOpen && activeTab === "chat") setUnreadCount(0);
    }, [activeTab, panelOpen]);

    useEffect(() => {
        const fetchSid = async () => {
            try {
                const sid =
                    typeof room.getSid === "function"
                        ? await room.getSid()
                        : (room as any).sid;
                if (sid) setRoomSid(sid);
            } catch (err) {
                console.error("Failed to get room SID:", err);
            }
        };
        if (room.state === "connected") {
            fetchSid();
        } else {
            room.once(RoomEvent.Connected, fetchSid);
            return () => {
                room.off(RoomEvent.Connected, fetchSid);
            };
        }
    }, [room, room.state]);

    useEffect(() => {
        if (!excalidrawAPI) return;
        import("@excalidraw/excalidraw").then((m) => {
            reconcileElementsRef.current = m.reconcileElements;
        });
    }, [excalidrawAPI]);

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (!document.hidden && hiddenAccumulatorRef.current.size > 0 && excalidrawAPI) {
                const accumulated = Array.from(hiddenAccumulatorRef.current.values());
                hiddenAccumulatorRef.current.clear();
                const reconcile = reconcileElementsRef.current;
                const merged = reconcile
                    ? reconcile(excalidrawAPI.getSceneElements(), accumulated, excalidrawAPI.getAppState())
                    : accumulated;
                excalidrawAPI.updateScene({ elements: merged });
            }
        };
        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () =>
            document.removeEventListener("visibilitychange", handleVisibilityChange);
    }, [excalidrawAPI]);

    // Counterpart to TeacherClassroom.tsx's uploadAndRelayFiles/
    // hydrateAndAddFiles pair -- this observer mirror never uploads, only
    // ever needs to turn a `{ s3Path }`-only file entry back into a real
    // dataURL. A file that already carries a dataURL (live peer sync always
    // does) is added as-is.
    const hydrateAndAddFiles = async (rawFiles: any[]) => {
        if (!excalidrawAPI || !rawFiles || rawFiles.length === 0) return;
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
            const res = await fetch(`${getApiBaseUrl()}/whiteboard/${classId}/image-sign`, {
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

    // Same trust boundary as the student/teacher clients: only the
    // "-teacher"-suffixed identity (minted server-side) can drive this
    // read-only mirror. An admin observer never publishes anything back.
    useEffect(() => {
        const handleDataReceived = (payload: Uint8Array, participant: any) => {
            try {
                if (!participant?.identity?.endsWith("-teacher")) return;
                const decoder = new TextDecoder();
                const message = JSON.parse(decoder.decode(payload));

                if (message.type === "TOGGLE_BOARD") {
                    setBoardEnabled(message.enabled);
                } else if (message.type === "CLEAR_BOARD" && excalidrawAPI) {
                    hiddenAccumulatorRef.current.clear();
                    excalidrawAPI.updateScene({ elements: [] });
                } else if (message.type === "EXCALIDRAW_SYNC" && excalidrawAPI) {
                    if (message.files) hydrateAndAddFiles(message.files);
                    if (document.hidden) {
                        for (const el of message.elements || []) {
                            hiddenAccumulatorRef.current.set(el.id, el);
                        }
                        return;
                    }
                    // message.elements is a diff - reconcile merges it into the
                    // existing scene instead of replacing it outright.
                    const reconcile = reconcileElementsRef.current;
                    const mergedElements = reconcile
                        ? reconcile(excalidrawAPI.getSceneElements(), message.elements, excalidrawAPI.getAppState())
                        : message.elements;
                    const sceneUpdate: any = { elements: mergedElements };
                    if (message.viewport) {
                        sceneUpdate.appState = {
                            scrollX: message.viewport.scrollX,
                            scrollY: message.viewport.scrollY,
                            zoom: { value: message.viewport.zoom },
                        };
                    }
                    excalidrawAPI.updateScene(sceneUpdate);
                }
            } catch (err) {}
        };
        room.on(RoomEvent.DataReceived, handleDataReceived);
        return () => {
            room.off(RoomEvent.DataReceived, handleDataReceived);
        };
    }, [room, excalidrawAPI]);

    useEffect(() => {
        // Guarded to fire exactly once per join - `session` changes reference on
        // every background token refresh, and without this guard each refresh
        // replayed history and stomped whatever's currently mirrored on screen.
        if (historyFetchedRef.current) return;

        const fetchWhiteboardHistory = async () => {
            try {
                const res = await fetch(
                    `${getApiBaseUrl()}/whiteboard/history/${classId}?sessionId=${roomSid}`,
                    { headers: { Authorization: `Bearer ${session?.access_token}` } },
                );
                const data = await res.json();
                if (data.events && data.events.length > 0 && excalidrawAPI) {
                    data.events.forEach((evt: any) => {
                        try {
                            const payload = JSON.parse(evt.payloadJsonb);
                            if (payload.type === "EXCALIDRAW_SYNC") {
                                if (payload.files && payload.files.length > 0) {
                                    hydrateAndAddFiles(payload.files);
                                }
                                const sceneUpdate: any = { elements: payload.elements };
                                if (payload.viewport) {
                                    sceneUpdate.appState = {
                                        scrollX: payload.viewport.scrollX,
                                        scrollY: payload.viewport.scrollY,
                                        zoom: { value: payload.viewport.zoom },
                                    };
                                }
                                excalidrawAPI.updateScene(sceneUpdate);
                            } else if (payload.type === "TOGGLE_BOARD") {
                                setBoardEnabled(payload.enabled);
                            }
                        } catch (e) {}
                    });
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

    // Dock cells: flat, no fill. Live state = orange rail on top; muted/off = red glyph.
    const iconBtn =
        "flex items-center justify-center h-14 w-12 text-slate-300 hover:bg-white/5 hover:text-white transition-colors outline-none focus-visible:bg-white/10";
    const iconBtnActive =
        "flex items-center justify-center h-14 w-12 text-white shadow-[inset_0_2px_0_#F87B1B] hover:bg-white/5 transition-colors outline-none focus-visible:bg-white/10";
    const iconBtnOff =
        "flex items-center justify-center h-14 w-12 text-red-400 hover:bg-white/5 transition-colors outline-none focus-visible:bg-white/10";
    const menuItemBtn =
        "w-full flex items-center gap-2 text-left text-sm px-2.5 py-1.5 rounded-lg text-white hover:bg-[#1D3163] disabled:opacity-50 disabled:cursor-not-allowed";
    const effectsActive = effectsState.watermark || effectsState.pip || effectsState.captions || blurOn;

    return (
        <>
            <RoomAudioRenderer />
            {/* Excalidraw's own bottom toolbar (zoom/undo-redo, collapsed
                hamburger) duplicates controls we already have and eats real
                estate below `lg` - see host/learn's identical comment for why
                this is a plain <style> tag instead of a Tailwind arbitrary
                selector (JIT scanner doesn't pick that up). */}
            <style>{`
                @media (max-width: 1023px) {
                    .App-toolbar { display: none !important; }
                }
            `}</style>
            <ClassroomShell
                identity={
                    <>
                        <h1 className="font-bold text-sm sm:text-base truncate max-w-[180px] sm:max-w-[320px] text-white" title={classTitle}>
                            {classTitle}
                        </h1>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shrink-0">
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                            Live
                        </span>
                        <span className="hidden sm:inline-flex rounded-full bg-[#1D3163] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shrink-0">
                            Admin observer
                        </span>
                    </>
                }
                controls={
                    <div className="flex items-stretch divide-x divide-white/10">
                      <div className="flex items-stretch">
                        <button onClick={toggleMic} title={micOn ? "Mute" : "Unmute"} aria-label={micOn ? "Mute" : "Unmute"} aria-pressed={micOn} className={micOn ? iconBtnActive : iconBtnOff}>
                            {micOn ? <Mic size={18} /> : <MicOff size={18} />}
                        </button>
                        <button onClick={toggleCam} title={camOn ? "Camera off" : "Camera on"} aria-label={camOn ? "Camera off" : "Camera on"} aria-pressed={camOn} className={camOn ? iconBtnActive : iconBtnOff}>
                            {camOn ? <Video size={18} /> : <VideoOff size={18} />}
                        </button>
                      </div>
                      <div className="flex items-stretch">
                        <button onClick={toggleScreen} title={screenOn ? "Stop sharing" : "Share screen"} aria-label={screenOn ? "Stop sharing" : "Share screen"} aria-pressed={screenOn} className={screenOn ? iconBtnActive : iconBtn}>
                            {screenOn ? <MonitorOff size={16} /> : <Monitor size={16} />}
                        </button>

                        <div className="relative" ref={effectsMenuRef}>
                            <button
                                onClick={() => setEffectsMenuOpen((v) => !v)}
                                title="Effects"
                                aria-label="Effects"
                                aria-expanded={effectsMenuOpen}
                                className={effectsActive ? iconBtnActive : iconBtn}
                            >
                                <Sparkles size={16} />
                            </button>
                            {effectsMenuOpen && (
                                <div className="absolute left-0 lg:left-1/2 lg:-translate-x-1/2 top-full mt-2 w-[260px] rounded-xl shadow-lg z-50 p-1 bg-[#11224E] border border-[#1D3163]">
                                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#9AA8C7] px-2.5 pt-2 pb-1">Video effects</p>
                                    {[
                                        { label: "Background blur", active: blurOn, onClick: () => toggleBlur() },
                                        { label: "Watermark / timestamp", active: effectsState.watermark, onClick: () => toggleEffect("watermark") },
                                        { label: "Webcam bubble on screen-share", active: effectsState.pip, onClick: () => screenOn && toggleEffect("pip"), disabled: !screenOn },
                                        { label: "Live captions", active: effectsState.captions, onClick: () => toggleEffect("captions") },
                                    ].map((item) => (
                                        <button key={item.label} onClick={item.onClick} disabled={item.disabled} className={menuItemBtn}>
                                            <span className="w-4 shrink-0 inline-flex text-[#F87B1B]">{item.active ? <Check size={16} /> : null}</span>
                                            {item.label}
                                        </button>
                                    ))}
                                    {effectsState.captions && (
                                        <p className="text-xs text-[#9AA8C7] px-2.5 pb-2 pt-1 max-w-[230px]">
                                            Captions are transcribed by your browser&apos;s speech service - audio leaves this device for
                                            transcription while captions are on.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="relative" ref={netMenuRef}>
                            <button
                                onClick={() => setNetOpen((v) => !v)}
                                title="Network diagnosis"
                                aria-label="Network diagnosis"
                                aria-expanded={netOpen}
                                className={lowBandwidth ? iconBtnActive : iconBtn}
                            >
                                <DashboardSquare1 size={16} />
                            </button>
                            {netOpen && (
                                <div className="absolute left-0 lg:left-1/2 lg:-translate-x-1/2 top-full mt-2 w-[280px] rounded-xl shadow-lg z-50 p-3 bg-[#11224E] border border-[#1D3163]">
                                    <p className="text-xs font-bold uppercase tracking-wide text-[#9AA8C7] mb-2">Network diagnosis</p>
                                    <div className="flex items-center gap-4 mb-3">
                                        <div className="flex items-center gap-1.5">
                                            <ArrowDownward size={15} className="text-[#9AA8C7]" />
                                            <div>
                                                <p className="text-sm font-semibold text-white">{downMbps === null ? "-" : `${downMbps.toFixed(1)} Mbps`}</p>
                                                <p className="text-[10px]" style={{ color: speedVerdict(downMbps).color }}>
                                                    {downMbps === null ? "Not tested" : speedVerdict(downMbps).label}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <ArrowUpward size={15} className="text-[#9AA8C7]" />
                                            <div>
                                                <p className="text-sm font-semibold text-white">{upMbps === null ? "-" : `${upMbps.toFixed(1)} Mbps`}</p>
                                                <p className="text-[10px]" style={{ color: speedVerdict(upMbps).color }}>
                                                    {upMbps === null ? "Not tested" : speedVerdict(upMbps).label}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        onClick={runNetworkTest}
                                        disabled={netTesting}
                                        className="w-full flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-semibold bg-[#1D3163] text-white hover:bg-[#25417F] transition-colors disabled:opacity-60"
                                    >
                                        {netTesting ? <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" /> : <DashboardSquare1 size={14} />}
                                        {netTesting ? "Testing…" : "Run test"}
                                    </button>
                                    <div className="w-full h-px bg-[#1D3163] my-3" />
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-semibold text-white">Low-bandwidth mode</p>
                                            <p className="text-[10px] text-[#9AA8C7] max-w-[170px]">
                                                Turns off cameras + screen-share (yours and everyone else&apos;s) to save data. You can still
                                                hear and use the whiteboard/chat.
                                            </p>
                                        </div>
                                        <Switch checked={lowBandwidth} onChange={toggleLowBandwidth} />
                                    </div>
                                </div>
                            )}
                        </div>
                      </div>
                    </div>
                }
                actions={
                    <>
                        <button
                            onClick={toggleFullscreen}
                            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                            aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                            className={`${iconBtn} max-sm:hidden`}
                        >
                            {isFullscreen ? <IconArrowsMinimize size={16} /> : <IconArrowsMaximize size={16} />}
                        </button>
                        <button
                            onClick={() => setShowTerminateConfirm(true)}
                            title="Terminate this live session for everyone"
                            className="flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-semibold whitespace-nowrap bg-red-600 hover:bg-red-700 text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1C42]"
                        >
                            <AlertTriangle size={16} />
                            <span className="hidden sm:inline">Terminate</span>
                        </button>
                        <button
                            onClick={onLeave}
                            title="Exit"
                            className="flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-semibold whitespace-nowrap bg-[#1D3163] hover:bg-[#25417F] text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1C42]"
                        >
                            <IconPhoneOff size={16} />
                            <span className="hidden sm:inline">Exit</span>
                        </button>
                    </>
                }
                stage={
                    <div className="relative flex-1 min-h-0 overflow-hidden bg-[#0A1836]">
                        {/* Excalidraw stays mounted at all times - toggling `boardEnabled`
                            only hides it visually so its state survives a hide/show cycle
                            instead of remounting blank. Screenshare-mode classes have no
                            live-synced board at all - this observer only ever sees the
                            teacher's board via their screenshare track below, so nothing
                            here mounts (matches StudentClassroom.tsx). */}
                        {!isScreenshareWhiteboard && (
                            <div
                                className="absolute inset-0 z-0 bg-[#f3f7fb] dark:bg-[#0A1836]"
                                style={{ visibility: boardEnabled ? "visible" : "hidden" }}
                            >
                                <Excalidraw
                                    excalidrawAPI={(api: any) => setExcalidrawAPI(api)}
                                    // Uncontrolled on purpose - see TeacherClassroom.tsx's
                                    // identical comment. A controlled `theme` prop stomped
                                    // the viewer's own light/dark pick back on every
                                    // re-render.
                                    initialData={{ appState: { theme: colorScheme as any, gridModeEnabled: true } }}
                                    viewModeEnabled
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
                                />
                            </div>
                        )}
                        {!isScreenshareWhiteboard && !boardEnabled && (
                            hostCamera ? (
                                <VerticalVideoLayout
                                    pinnedIdentity={hostCamera.participant.identity}
                                    onPin={() => {}}
                                    incidents={[]}
                                />
                            ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-[#9AA8C7]">
                                    <div className="text-center">
                                        <Presentation size={48} className="mx-auto mb-4 opacity-60" />
                                        <p>No active presentation</p>
                                    </div>
                                </div>
                            )
                        )}
                        {isScreenshareWhiteboard && !pinnedIdentity && (
                            teacherScreenTrack ? (
                                <div className="absolute inset-0 z-0 bg-[#0A1836] overflow-hidden">
                                    <ParticipantTile
                                        trackRef={teacherScreenTrack}
                                        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                                    />
                                </div>
                            ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-[#9AA8C7]">
                                    <div className="text-center">
                                        <Monitor size={48} className="mx-auto mb-4 opacity-60" />
                                        <p>Waiting for teacher&apos;s screen</p>
                                    </div>
                                </div>
                            )
                        )}
                        {pinnedIdentity && pinnedTrack && (
                            <div className="absolute inset-0 z-10 bg-[#0A1836] overflow-hidden">
                                <ParticipantTile
                                    trackRef={pinnedTrack}
                                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                                />
                                <div className="absolute top-3 left-3 max-w-[60%] bg-[#0E1C42] border border-[#1D3163] text-white text-xs font-semibold px-2.5 py-1 rounded-md flex items-center gap-1.5">
                                    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="shrink-0">
                                        <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                                    </svg>
                                    <span className="truncate">{pinnedTrack.participant.name || pinnedTrack.participant.identity}</span>
                                </div>
                                <button
                                    onClick={() => setPinnedIdentity(null)}
                                    className="absolute top-3 right-3 bg-[#0E1C42] border border-[#1D3163] text-white text-xs font-semibold px-2.5 py-1 rounded-md hover:bg-[#1D3163] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                                >
                                    Unpin
                                </button>
                            </div>
                        )}
                    </div>
                }
                tabs={[
                    { id: "people", label: "People", icon: <Users size={14} /> },
                    { id: "chat", label: "Chat", icon: <MessageSquare size={14} />, badge: unreadCount, badgeTone: "alert" },
                ]}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                panelOpen={panelOpen}
                onPanelOpenChange={setPanelOpen}
                unreadCount={unreadCount}
                panels={[
                    {
                        id: "people",
                        node: (
                            <div className="flex-1 min-h-0 overflow-y-auto p-3 relative">
                                <VerticalVideoLayout pinnedIdentity={pinnedIdentity} onPin={setPinnedIdentity} incidents={[]} />
                            </div>
                        ),
                    },
                    {
                        id: "chat",
                        node: (
                            <>
                                <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                                    <ClassroomChat
                                        token={session?.access_token}
                                        classId={classId}
                                        userId={session?.user?.id}
                                        userRole="ADMIN"
                                        userName={session?.user?.user_metadata?.full_name || session?.user?.email}
                                        sessionId={roomSid}
                                        readOnly
                                        onNewMessage={() => {
                                            if (!panelOpen || activeTab !== "chat") setUnreadCount((c) => c + 1);
                                        }}
                                        onRecordingEvent={(msg: any) => {
                                            // Fires whether THIS admin was the one who terminated it or
                                            // it's a different admin/the teacher ending it - everyone in
                                            // the room gets the same broadcast. The room itself gets
                                            // force-deleted a few seconds later (see terminateClass/
                                            // endClass), which triggers the outer onDisconnected redirect;
                                            // this notice is just so it isn't a silent, unexplained kick.
                                            if (msg.event === "class_ending") {
                                                setClassEndingNotice(
                                                    msg.reason === "admin_terminated"
                                                        ? "This class was terminated by an administrator."
                                                        : "This class is ending.",
                                                );
                                            }
                                        }}
                                        onPollEvent={handlePollEvent}
                                    />
                                </div>
                                {openPoll ? (
                                    <div className="shrink-0 mx-3 mb-3 px-3 py-2.5 rounded-lg border border-[#1D3163] bg-[#11224E] flex items-center gap-2">
                                        <ChartBar size={15} className="shrink-0 text-[#F87B1B]" />
                                        <p className="text-xs font-semibold line-clamp-2 text-white">Poll in progress: {openPoll.questionText}</p>
                                    </div>
                                ) : null}
                            </>
                        ),
                    },
                ]}
            />

            <PollLeaderboardModal
                opened={!!pollLeaderboard}
                onClose={() => setPollLeaderboard(null)}
                questionText={pollLeaderboard?.questionText || ""}
                top10={pollLeaderboard?.top10 || []}
                totalSubmissions={pollLeaderboard?.totalSubmissions || 0}
            />

            {classEndingNotice && (
                <div className="fixed inset-0 z-[300] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-[#11224E] text-white rounded-2xl shadow-2xl border border-[#1D3163] w-full max-w-sm p-8 text-center flex flex-col items-center gap-4">
                        <AlertTriangle size={40} className="text-red-500" />
                        <h2 className="text-lg font-bold">{classEndingNotice}</h2>
                        <p className="text-sm text-[#9AA8C7]">You&apos;ll be returned to the schedule shortly…</p>
                    </div>
                </div>
            )}

            {showTerminateConfirm && (
                <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-[#11224E] text-white rounded-2xl shadow-2xl border border-[#1D3163] w-full max-w-md overflow-hidden p-6">
                        <div className="flex items-center gap-2 mb-3">
                            <AlertTriangle size={20} className="text-red-500" />
                            <h2 className="text-lg font-bold">Terminate this session?</h2>
                        </div>
                        <p className="text-sm text-[#9AA8C7] mb-6">
                            Everyone currently in this class - teacher, students, any other observer - will be
                            notified this class was ended by an administrator and disconnected. This cannot be undone.
                        </p>
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={handleTerminate}
                                disabled={terminating}
                                className="w-full py-3 px-4 rounded-xl font-semibold bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white transition-colors"
                            >
                                {terminating ? "Terminating…" : "Terminate for Everyone"}
                            </button>
                            <button
                                onClick={() => setShowTerminateConfirm(false)}
                                disabled={terminating}
                                className="w-full py-3 px-4 rounded-xl font-semibold bg-[#1D3163] hover:bg-[#25417F] text-white transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <TabPip pinnedIdentity={pinnedIdentity} onLeave={onLeave} />
        </>
    );
}

// Admin's classroom view: can speak/share camera+screen like the host (see the
// canPublish:true grant + comment on adminObserveRoom, controllers.ts), can
// never touch the whiteboard (independent, unrelated gates - see the comment
// there), and can terminate the session for everyone via the button above.
export default function AdminObserverClassroomPage({
    params,
}: {
    params: Promise<{ classId: string }>;
}) {
    const { classId } = use(params);
    const router = useRouter();
    const searchParams = useSearchParams();
    const classTitle = searchParams.get("title") || "Live Class";
    const { colorScheme } = useMantineColorScheme();

    const [session, setSession] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [roomData, setRoomData] = useState<{
        token: string;
        ws_url: string;
        whiteboardMode?: "whiteboard" | "screenshare";
    } | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    // Pre-join consent gate - an admin MAY barge in directly (skipping consent
    // entirely), but "Ask for consent" is still offered as the courteous default.
    const [consentState, setConsentState] = useState<"pending" | "asking" | "denied" | "approved">("pending");
    const consentWsRef = useRef<WebSocket | null>(null);

    const askForConsent = useCallback(() => {
        if (!session?.access_token) return;
        setConsentState("asking");
        const wsBase = getWsBaseUrl();
        const ws = new WebSocket(`${wsBase}/classroom/stream?token=${session.access_token}&classId=${classId}`);
        consentWsRef.current = ws;
        // Sending on ws.onopen races the server's async open() handler (it
        // awaits verifyToken + a couple DB queries before ws.data.user is set)
        // -- a message arriving before that resolves is silently dropped
        // (see handleChatMessage's `if (!user) return`). The server's first
        // reply, chat_history, only ever arrives AFTER ws.data.user is set, so
        // wait for it as a ready signal instead of sending immediately.
        let requestSent = false;
        ws.onmessage = (event) => {
            try {
                const payload = JSON.parse(event.data);
                if (!requestSent) {
                    requestSent = true;
                    ws.send(JSON.stringify({ type: "JOIN_CONSENT_REQUEST", requesterName: "An admin" }));
                }
                if (payload.event === "join_consent_response" && payload.requesterId === session.user?.id) {
                    setConsentState(payload.decision === "approved" ? "approved" : "denied");
                    ws.close();
                }
            } catch {}
        };
        ws.onerror = () => setConsentState("pending");
    }, [session, classId]);

    useEffect(() => {
        return () => { consentWsRef.current?.close(); };
    }, []);

    const fetchRoomToken = useCallback(
        async (currentSession: any) => {
            try {
                const res = await fetch(
                    `${getApiBaseUrl()}/admin/classes/${classId}/observe`,
                    {
                        method: "POST",
                        headers: {
                            Authorization: `Bearer ${currentSession.access_token}`,
                        },
                    },
                );
                const data = await res.json();
                if (data.success) {
                    setRoomData({ token: data.token, ws_url: data.ws_url, whiteboardMode: data.whiteboardMode });
                } else {
                    setErrorMsg(data.error || "Failed to join this class as an observer.");
                }
            } catch (err) {
                console.error(err);
                setErrorMsg("Network error connecting to the classroom service.");
            } finally {
                setLoading(false);
            }
        },
        [classId],
    );

    useEffect(() => {
        let redirected = false;
        let gotSession = false;
        const goToLogin = () => {
            if (redirected || gotSession) return;
            redirected = true;
            window.location.href = getLoginUrl() + "?return_to=/admin&role=ADMIN";
        };

        const fetchSession = async () => {
            const {
                data: { session: currentSession },
            } = await supabase.getSession();
            if (currentSession) {
                gotSession = true;
                setSession(currentSession);
                setLoading(false);
                return;
            }
            // A fresh page load can race Supabase's own session-hydration/
            // token-refresh from storage - confirmed this redirected a real,
            // already-signed-in admin to login even though a valid session
            // existed a moment later. Re-check once, giving
            // onAuthStateChange's own INITIAL_SESSION delivery a real
            // chance to land, instead of bailing on the first empty read.
            setTimeout(async () => {
                if (gotSession) return;
                const {
                    data: { session: retrySession },
                } = await supabase.getSession();
                if (retrySession) {
                    gotSession = true;
                    setSession(retrySession);
                    setLoading(false);
                } else {
                    goToLogin();
                }
            }, 800);
        };
        fetchSession();

        const {
            data: { subscription },
        } = supabase.onAuthStateChange((_event, currentSession) => {
            if (currentSession) {
                gotSession = true;
                setSession(currentSession);
                setLoading(false);
            }
        });
        return () => subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (consentState !== "approved" || !session) return;
        setLoading(true);
        fetchRoomToken(session);
    }, [consentState, session, fetchRoomToken]);

    const handleLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    if (loading) {
        return (
            <ClassroomGate
                status={consentState === "approved" ? "Joining" : "Loading"}
                title={consentState === "approved" ? "Joining as observer..." : "Loading class..."}
            >
                <Loader2 className="mt-6 animate-spin text-[#F87B1B]" size={28} />
            </ClassroomGate>
        );
    }

    if (consentState !== "approved") {
        return (
            <ClassroomGate
                status={consentState === "denied" ? "Declined" : consentState === "asking" ? "Waiting" : "Consent"}
                tone={consentState === "denied" ? "danger" : "default"}
                title={
                    consentState === "pending"
                        ? `Join ${classTitle}?`
                        : consentState === "asking"
                            ? "Waiting for the teacher's response"
                            : "Teacher declined"
                }
            >
                {consentState === "pending" && (
                    <>
                        <p className="mt-3 text-sm text-slate-300">
                            Ask the teacher for permission, or join directly as an admin.
                        </p>
                        <div className="mt-6 flex flex-wrap items-center gap-3">
                            <button onClick={askForConsent} className={gateBtnPrimary}>Ask for consent</button>
                            <button onClick={() => setConsentState("approved")} className={gateBtnSecondary}>Barge in directly</button>
                            <button onClick={() => router.back()} className={gateBtnGhost}>Go back</button>
                        </div>
                    </>
                )}
                {consentState === "asking" && (
                    <>
                        <p className="mt-3 text-sm text-slate-300">This closes automatically once the teacher responds.</p>
                        <div className="mt-6">
                            <button
                                onClick={() => { consentWsRef.current?.close(); setConsentState("pending"); }}
                                className={gateBtnSecondary}
                            >
                                Cancel
                            </button>
                        </div>
                    </>
                )}
                {consentState === "denied" && (
                    <>
                        <p className="mt-3 text-sm text-slate-300">
                            The teacher didn&apos;t allow the request. You can still barge in as an admin if needed.
                        </p>
                        <div className="mt-6 flex flex-wrap items-center gap-3">
                            <button onClick={() => setConsentState("approved")} className={gateBtnPrimary}>Barge in directly</button>
                            <button onClick={() => router.back()} className={gateBtnGhost}>Go back</button>
                        </div>
                    </>
                )}
            </ClassroomGate>
        );
    }

    if (errorMsg || !roomData) {
        return (
            <ClassroomGate status="Error" tone="danger" title="Unable to join">
                <p className="mt-3 text-sm text-slate-300">
                    {errorMsg || "This class isn't available to observe right now."}
                </p>
                <div className="mt-6">
                    <button onClick={() => router.push("/schedule")} className={`${gateBtnPrimary} inline-flex items-center gap-2`}>
                        <ArrowLeft size={18} /> Back to Schedule
                    </button>
                </div>
            </ClassroomGate>
        );
    }

    return (
        <LiveKitRoom
            video={false}
            audio={false}
            token={roomData.token}
            serverUrl={roomData.ws_url}
            connect={true}
            data-lk-theme={colorScheme}
            className="h-screen w-full"
            onDisconnected={() => router.push("/schedule")}
        >
            <div className="h-screen bg-[var(--surface)]">
                <div className="max-lg:landscape:hidden">
                    <Navbar session={session} onLogout={handleLogout} />
                </div>
                <ForcedColorScheme scheme="dark">
                    <ObserverRoom
                        classId={classId}
                        classTitle={classTitle}
                        session={session}
                        onLeave={() => router.push("/schedule")}
                        whiteboardMode={roomData.whiteboardMode}
                    />
                </ForcedColorScheme>
            </div>
        </LiveKitRoom>
    );
}
