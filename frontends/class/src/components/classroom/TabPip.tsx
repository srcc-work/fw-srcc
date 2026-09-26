"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Track } from "livekit-client";
import {
    useTracks,
    useParticipants,
    useLocalParticipant,
    useIsSpeaking,
    useTrackMutedIndicator,
    VideoTrack,
    isTrackReference,
} from "@livekit/components-react";
import { sortTrackReferences, type TrackReferenceOrPlaceholder } from "@livekit/components-core";
import { Microphone1, Video } from "@tailgrids/icons";
import { MicrophoneOff as IconMicrophoneOff, VideoOff as IconVideoOff, PhoneOff as IconPhoneOff, PictureInPictureOn as IconPictureInPictureOn, ScreenShare as IconScreenShare, ScreenShareOff as IconScreenShareOff } from "@/components/icons/ClassroomIcons";

// Minimum a tile is ever allowed to shrink to before the grid drops a
// column instead - and the floor the PiP window itself gets resized back
// up to if the user drags it smaller than this (see updateRealSize).
const MIN_TILE_WIDTH = 88;
const MIN_WINDOW_WIDTH = MIN_TILE_WIDTH + 24;

function initialsFor(name?: string, identity?: string) {
    const label = (name || identity || "?").trim();
    const parts = label.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Deliberately NOT <ParticipantTile> - confirmed in @livekit/components-react's
// own source that its internal VideoTrack always creates its
// IntersectionObserver off the OPENER window's global (module-level code
// here still runs in the opener's JS realm; only DOM nodes are portaled
// into the PiP window) and observes a target that lives in a DIFFERENT
// document - a cross-realm IntersectionObserver, which never correctly
// reports intersecting. When the room connects with autoSubscribe (the
// default), ParticipantTile reads that as "not visible" and, after a 3s
// debounce, calls publication.setSubscribed(false) on the remote track -
// silently unsubscribing it. That's the real cause of "sometimes black
// track, sometimes nothing": the tile was auto-unsubscribed by a visibility
// check that can never succeed in a popped-out window. VideoTrack's
// manageSubscription prop can't be overridden per-instance through
// ParticipantTile (it's pulled straight from room-level context with no
// override), so the fix is a lightweight custom tile built from public
// hooks instead, with manageSubscription explicitly forced off.
function PipTile({
    trackRef,
    width,
    fontSize,
    isScreenShare,
}: {
    trackRef: TrackReferenceOrPlaceholder;
    width: number | undefined;
    fontSize: number;
    isScreenShare?: boolean;
}) {
    const isSpeaking = useIsSpeaking(trackRef.participant);
    const { isMuted } = useTrackMutedIndicator({ participant: trackRef.participant, source: Track.Source.Microphone });
    const hasVideo = isTrackReference(trackRef);
    const label = isScreenShare
        ? `${trackRef.participant.name || trackRef.participant.identity}'s screen`
        : trackRef.participant.name || trackRef.participant.identity;
    return (
        <div
            style={{
                position: "relative",
                width,
                aspectRatio: "16/9",
                flexShrink: 0,
                borderRadius: 0,
                overflow: "hidden",
                background: "#0A1836",
                outline: isSpeaking ? "2px solid #F87B1B" : "1px solid #1D3163",
                outlineOffset: -1,
            }}
        >
            {hasVideo ? (
                <VideoTrack
                    trackRef={trackRef as any}
                    manageSubscription={false}
                    style={{ width: "100%", height: "100%", objectFit: isScreenShare ? "contain" : "cover", background: "#000" }}
                />
            ) : (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div
                        style={{
                            width: "38%",
                            aspectRatio: "1",
                            borderRadius: 4,
                            background: "#1D3163",
                            color: "#cbd5e1",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: fontSize * 1.4,
                            fontFamily: "sans-serif",
                            fontWeight: 600,
                        }}
                    >
                        {initialsFor(trackRef.participant.name, trackRef.participant.identity)}
                    </div>
                </div>
            )}
            <div
                style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    bottom: 0,
                    padding: "2px 6px",
                    background: "rgba(10,24,54,0.88)",
                    display: "flex",
                    alignItems: "center",
                    gap: 3,
                    fontSize,
                    lineHeight: 1.2,
                    color: "#fff",
                    fontFamily: "sans-serif",
                    pointerEvents: "none",
                }}
            >
                {!isScreenShare && isMuted && <IconMicrophoneOff size={Math.max(10, Math.round(fontSize * 1.1))} />}
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
            </div>
        </div>
    );
}

// Chrome's Document Picture-in-Picture API - not yet in TS's lib.dom.d.ts.
declare global {
    interface Window {
        documentPictureInPicture?: {
            requestWindow(options?: { width?: number; height?: number; preferInitialWindowPlacement?: boolean }): Promise<Window>;
            window: Window | null;
        };
    }
}

// Real Google-Meet-style tab-switch PiP, driven ONLY by
// navigator.mediaSession.setActionHandler('enterpictureinpicture', ...) -
// see https://developer.chrome.com/blog/automatic-picture-in-picture. This
// is the ONLY entry point Chrome grants real transient activation to for an
// automatic (no-click) requestWindow() call; a page calling requestWindow()
// itself from its own visibilitychange listener has no activation at all,
// which is why an earlier version of this (calling openPip() directly from
// a visibilitychange listener) would only ever open once - it was relying
// on left-over "sticky activation" from the initial page load, which is
// spent after the first use and never granted again. Eligibility (per
// Chrome's docs) requires actively capturing camera/mic via getUserMedia
// (every publishing participant here already is) or an actively "playing"
// Media Session, hence also stamping playbackState/metadata below.
//
// This does NOT touch the LiveKitRoom connection lifecycle at all - the tab
// merely loses focus, the page/room stay fully mounted, so there's zero risk
// to join/leave/reconnect behavior anywhere else in the classroom.
export function TabPip({
    pinnedIdentity,
    canControl = true,
    onLeave,
}: {
    pinnedIdentity?: string | null;
    canControl?: boolean;
    onLeave?: () => void;
}) {
    const participants = useParticipants();
    const cameraTracks = useTracks([Track.Source.Camera]);
    const screenTracks = useTracks([Track.Source.ScreenShare]);
    const { localParticipant } = useLocalParticipant();
    const [pipWindow, setPipWindow] = useState<Window | null>(null);
    const pipWindowRef = useRef<Window | null>(null);
    // Set once the PiP window is closed by its own native "X" button (not by
    // us calling closePip() ourselves, e.g. on tab-refocus or unmount - see
    // suppressDismissRef below) - from then on the automatic mediaSession
    // trigger stops reopening it, until the user explicitly uses the manual
    // "Pop out" button again (which re-arms it).
    const dismissedRef = useRef(false);
    // Set to true right before WE call pipWin.close() ourselves, so the
    // resulting 'pagehide' event isn't mistaken for a user-initiated close.
    const suppressDismissRef = useRef(false);
    const [micOn, setMicOn] = useState(localParticipant.isMicrophoneEnabled);
    const [camOn, setCamOn] = useState(localParticipant.isCameraEnabled);
    const [screenOn, setScreenOn] = useState(localParticipant.isScreenShareEnabled);
    // Tile width is computed from pipWin.outerWidth (the real physical
    // window, read off the window handle) divided into columns - not from
    // anything measured inside the document, since this document's own CSS
    // layout viewport mirrors the OPENER page's viewport, not the real PiP
    // window (confirmed experimentally). Height follows from a 16:9
    // aspect-ratio on the width rather than stretching to fill. DO NOT
    // switch this back to measuring from inside the PiP document (%, vw,
    // ResizeObserver) - that was the earlier "black empty space" /
    // off-center-controls bug, both caused by measuring the wrong (phantom)
    // canvas.
    const [gridWidth, setGridWidth] = useState(0);
    const [gridHeight, setGridHeight] = useState(0);
    const [winWidth, setWinWidth] = useState(0);

    useEffect(() => {
        setMicOn(localParticipant.isMicrophoneEnabled);
        setCamOn(localParticipant.isCameraEnabled);
        setScreenOn(localParticipant.isScreenShareEnabled);
    }, [localParticipant.isMicrophoneEnabled, localParticipant.isCameraEnabled, localParticipant.isScreenShareEnabled]);

    const closePip = useCallback(() => {
        suppressDismissRef.current = true;
        pipWindowRef.current?.close();
        pipWindowRef.current = null;
        setPipWindow(null);
    }, []);

    // Shared open path for both the manual "Pop out" button (real click,
    // guaranteed activation) and the automatic mediaSession trigger (Chrome
    // grants that call its own activation). `force` is only passed by the
    // manual button - it re-arms auto-reopen after a user has explicitly
    // closed the PiP window via its native "X".
    const openPip = useCallback(async (opts?: { force?: boolean }) => {
        if (typeof window === "undefined" || !("documentPictureInPicture" in window)) return;
        if (pipWindowRef.current) return;
        if (dismissedRef.current && !opts?.force) return;
        if (opts?.force) dismissedRef.current = false;
        try {
                // 480x320: a modest starting size, not a hard constraint - Chrome
                // may adjust it (and the user can drag-resize the window, same as
                // real Meet's PiP), so the content grid below is fully responsive
                // rather than tuned to one exact size.
                const pipWin = await window.documentPictureInPicture!.requestWindow({ width: 480, height: 320, preferInitialWindowPlacement: true });
                // Without an explicit viewport meta tag, Chrome renders this fresh
                // document against the OPENER tab's layout viewport instead of the
                // PiP window's real (much smaller) pixel size - content paints fine
                // internally but sits past the edge of what the small floating
                // window actually shows. This is what forces the real size to be
                // used for 100vw/100vh and all layout below.
                const viewportMeta = pipWin.document.createElement("meta");
                viewportMeta.name = "viewport";
                viewportMeta.content = "width=device-width, initial-scale=1";
                pipWin.document.head.appendChild(viewportMeta);
                // Copy same-origin stylesheets so any Mantine/Tailwind classes used
                // inside the portal render correctly; cross-origin sheets (fonts
                // etc.) get linked instead of inlined since cssRules throws for those.
                Array.from(document.styleSheets).forEach((sheet) => {
                    try {
                        const cssText = Array.from(sheet.cssRules).map((r) => r.cssText).join("");
                        const style = pipWin.document.createElement("style");
                        style.textContent = cssText;
                        pipWin.document.head.appendChild(style);
                    } catch {
                        if (sheet.href) {
                            const link = pipWin.document.createElement("link");
                            link.rel = "stylesheet";
                            link.href = sheet.href;
                            pipWin.document.head.appendChild(link);
                        }
                    }
                });
                // requestWindow()'s width/height options aren't reliably honored
                // for the window opened without real transient activation (see
                // comment above) - CSS measurement (%, vw, ResizeObserver) all
                // agree with each other but not with the real visible window
                // frame, since the whole document renders against a too-large
                // inherited canvas. Forcing an explicit resize after open is the
                // one lever that changes the actual OS window instead of asking
                // for a size passively.
                try {
                    pipWin.resizeTo(480, 320);
                } catch {
                    // ignore - resizeTo can be blocked by the browser in some contexts
                }
                // Percentage heights need a defined-height ancestor chain -
                // without this, our root div's height:100% resolves to 0 since
                // html/body have no explicit height by default.
                pipWin.document.documentElement.style.height = "100%";
                pipWin.document.body.style.height = "100%";
                pipWin.document.body.style.margin = "0";
                pipWin.document.body.style.background = "#000";
                pipWin.document.body.style.overflow = "hidden";
                pipWindowRef.current = pipWin;
                setPipWindow(pipWin);
                // Confirmed by direct experiment: this document's CSS layout
                // viewport (and therefore innerWidth/vw/%/ResizeObserver - every
                // measurement taken FROM WITHIN it) mirrors the OPENER page's own
                // viewport, not the real PiP window frame - changing the opener's
                // viewport changed innerWidth to match it exactly, regardless of
                // what requestWindow() was asked for. pipWin.outerWidth (read off
                // the window handle itself, not measured via the document's
                // layout) is the one number that reflects the real window, so
                // tile sizing below is driven from that instead.
                const updateRealSize = () => {
                    // Enforce a floor on the real OS window size: below this,
                    // a single-column tile would have to shrink under
                    // MIN_TILE_WIDTH. Only ever resizes UP when under the
                    // floor, so this can't loop against its own resize event.
                    if (pipWin.outerWidth < MIN_WINDOW_WIDTH) {
                        try {
                            pipWin.resizeTo(MIN_WINDOW_WIDTH, Math.max(pipWin.outerHeight, 180));
                        } catch {
                            // resizeTo can be blocked by the browser in some contexts
                        }
                    }
                    // Root wrapper's width must ALSO be pinned to the real
                    // outerWidth, not left as "100%" - that still resolves
                    // against the phantom canvas, which is why the controls bar
                    // (centered within it) rendered mostly off the edge of the
                    // real visible window.
                    setWinWidth(pipWin.outerWidth);
                    setGridWidth(Math.max(0, pipWin.outerWidth - 10));
                    // -40 for the browser's own PiP window titlebar (the
                    // "localhost:3107" info bar) - that's outside document.body
                    // but still counted in outerHeight.
                    setGridHeight(Math.max(0, pipWin.outerHeight - 40));
                };
                updateRealSize();
                pipWin.addEventListener("resize", updateRealSize);
                pipWin.addEventListener("pagehide", () => {
                    pipWindowRef.current = null;
                    setPipWindow(null);
                    if (suppressDismissRef.current) {
                        // We closed it ourselves (tab refocus / unmount) - not a
                        // user dismissal, auto-reopen stays armed.
                        suppressDismissRef.current = false;
                    } else {
                        // User closed the PiP window's own native "X" - stop
                        // auto-reopening until they hit the manual button again.
                        dismissedRef.current = true;
                    }
                });
            } catch {
                // requestWindow rejects without transient user activation on some
                // browsers/timings - degrades to simply not showing PiP that time.
            }
    }, []);

    useEffect(() => {
        if (typeof window === "undefined" || !("documentPictureInPicture" in window)) return;

        if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
            try {
                (navigator.mediaSession as any).setActionHandler("enterpictureinpicture", () => { void openPip(); });
            } catch {
                // ignore
            }
            // Automatic PiP eligibility also accepts an actively "playing" Media
            // Session (in addition to actively capturing camera/mic, which every
            // publishing participant already satisfies via getUserMedia) - cheap
            // to also stamp so muted/audio-only/observer participants stay
            // eligible too.
            try {
                (navigator.mediaSession as any).playbackState = "playing";
                if (typeof (window as any).MediaMetadata === "function") {
                    (navigator.mediaSession as any).metadata = new (window as any).MediaMetadata({ title: "Live Class" });
                }
            } catch {
                // ignore
            }
        }

        // Auto-close on returning to the tab (not a user dismissal - the
        // mediaSession trigger stays armed for the next tab-hide).
        const onVisibilityChange = () => {
            if (!document.hidden && pipWindowRef.current) closePip();
        };
        document.addEventListener("visibilitychange", onVisibilityChange);

        return () => {
            document.removeEventListener("visibilitychange", onVisibilityChange);
            if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
                try {
                    (navigator.mediaSession as any).setActionHandler("enterpictureinpicture", null);
                } catch {
                    // ignore
                }
            }
            closePip();
        };
    }, [openPip, closePip]);

    if (!pipWindow) {
        if (typeof window === "undefined" || !("documentPictureInPicture" in window)) return null;
        // Manual fallback / re-arm button: a real click carries real
        // activation (guaranteed-correct size) and, if the user had
        // previously closed the PiP via its native "X", clicking this again
        // re-arms the automatic tab-hide trigger.
        return (
            <button
                onClick={() => { void openPip({ force: true }); }}
                title="Pop out video (Picture-in-Picture)"
                style={{ position: "fixed", bottom: 16, right: 16, zIndex: 1000, width: 44, height: 44, borderRadius: 8, border: "1px solid #1D3163", background: "#0A1836", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 8px rgba(0,0,0,0.3)" }}
            >
                <IconPictureInPictureOn size={18} />
            </button>
        );
    }

    // One tile per participant, always - not just those currently
    // publishing video. A participant with camera on gets their real video
    // TrackReference; everyone else (camera off/muted, or camera+mic both
    // off) gets a TrackReferencePlaceholder, which ParticipantTile already
    // renders as an avatar, and which already carries a built-in
    // speaking-indicator border (driven by participant.isSpeaking) - so an
    // audio-only participant's tile visibly pulses while they talk with no
    // extra code. Screen shares get their own separate tile alongside a
    // participant's camera/placeholder tile, same as real Meet.
    const camByIdentity = new Map(
        cameraTracks.filter((t) => !t.publication?.isMuted).map((t) => [t.participant.identity, t] as const),
    );
    const cameraOrPlaceholder: TrackReferenceOrPlaceholder[] = participants.map((p) => {
        const real = camByIdentity.get(p.identity);
        if (real) return real;
        return { participant: p, source: Track.Source.Camera };
    });
    // sortTrackReferences already implements the industry-standard order:
    // local camera first, then screen shares, then remote tracks sorted by
    // who's actively speaking / spoke most recently / has video on - and it
    // works the same for real tracks and placeholders since it only reads
    // participant.isSpeaking / isCameraEnabled, not the track itself. Don't
    // hand-roll a speaking sort on top of this.
    const sorted = sortTrackReferences([...screenTracks, ...cameraOrPlaceholder]);
    const pinnedTrack = pinnedIdentity ? sorted.find((t) => t.participant.identity === pinnedIdentity) : undefined;
    const restTracks = pinnedTrack ? sorted.filter((t) => t !== pinnedTrack) : sorted;
    const trackKey = (t: (typeof sorted)[number]) => `${t.participant.identity}-${t.source}`;
    // Row-by-row, not a fixed 3-column CSS grid: a CSS grid leaves the last
    // partial row's empty cells as dead black space. Each row is its own
    // flex container instead - but every row uses the SAME fixed column
    // count (not that row's own item count), so a short last row's tile(s)
    // stay the same small size as every other tile and just leave trailing
    // empty space, instead of stretching to fill the whole row width. That
    // stretch-to-fill-a-partial-row behavior was the actual "division
    // mistake": with 4 tiles and no pin (3 + 1), the lone last tile used to
    // get width = gridWidth / 1 = the ENTIRE window width - one giant tile
    // plus a wall of black space below it, instead of small tiles like a
    // real Meet mosaic.
    const GAP = 3;
    // Column count is now driven by MIN_TILE_WIDTH, not a flat 3 - as the
    // real window shrinks, drop a column (reflowing the freed-up track onto
    // the next row) rather than let every tile keep shrinking past the
    // point of being useless. updateRealSize's window-resize floor means
    // gridWidth can never get so small that this bottoms out below 1 col.
    const maxColsByWidth = gridWidth > 0 ? Math.max(1, Math.floor((gridWidth + GAP) / (MIN_TILE_WIDTH + GAP))) : 3;
    const cols = Math.max(1, Math.min(maxColsByWidth, restTracks.length || 1));
    const rows: (typeof sorted)[] = [];
    for (let i = 0; i < restTracks.length; i += cols) rows.push(restTracks.slice(i, i + cols));
    // Width per tile = measured real box width / column count for the
    // whole grid (not the current row's item count). Height is 16:9 off
    // that width, not a stretch-to-fill - so nothing depends on the
    // window's reported height, which has proven just as unreliable as its
    // width in testing.
    const widthFor = (colsForTile: number) =>
        gridWidth > 0 ? Math.max(MIN_TILE_WIDTH, Math.floor((gridWidth - GAP * (colsForTile - 1)) / colsForTile)) : undefined;
    // Label/mic-icon font size scales with tile width instead of a flat
    // size - a 1-column tile filling most of the window got an
    // illegibly-tiny fixed label before; a 4+ column grid needs it small
    // enough not to overflow a ~90px tile.
    const fontSizeFor = (tileWidth: number | undefined) =>
        tileWidth ? Math.max(9, Math.min(13, Math.round(tileWidth / 9))) : 11;
    const rowFontSize = fontSizeFor(widthFor(cols));
    const pinnedFontSize = Math.max(11, Math.min(16, Math.round((gridWidth || 160) / 14)));

    const handleLeaveClick = () => {
        // The "end class?" confirmation this triggers renders in the OPENER
        // tab (the PiP portal only holds this tile grid, not the rest of the
        // app) - if the user is actually looking at the PiP window right
        // now, they'd never see that prompt appear. window here is the
        // opener's own window (this component's code runs in the opener's
        // JS realm; only the DOM nodes are portaled into the PiP document),
        // so focusing it switches the browser to that tab. Called
        // synchronously inside a real click handler on the PiP window, which
        // Chrome honors as carrying enough activation to switch tabs.
        try { window.focus(); } catch { /* ignore */ }
        onLeave?.();
    };

    return createPortal(
        <div data-lk-theme="default" style={{ display: "flex", flexDirection: "column", width: winWidth > 0 ? `${winWidth}px` : "100%", height: gridHeight > 0 ? `${gridHeight}px` : "100%", overflow: "hidden" }}>
            <div style={{ flex: 1, minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: GAP, padding: GAP, overflowY: "auto", overflowX: "hidden" }}>
                {sorted.length > 0 ? (
                    <>
                        {pinnedTrack && (
                            <PipTile
                                trackRef={pinnedTrack}
                                width={widthFor(1)}
                                fontSize={pinnedFontSize}
                                isScreenShare={pinnedTrack.source === Track.Source.ScreenShare}
                            />
                        )}
                        {rows.map((row, i) => (
                            <div key={i} style={{ flexShrink: 0, display: "flex", gap: GAP }}>
                                {row.map((t) => (
                                    <PipTile
                                        key={trackKey(t)}
                                        trackRef={t}
                                        width={widthFor(cols)}
                                        fontSize={rowFontSize}
                                        isScreenShare={t.source === Track.Source.ScreenShare}
                                    />
                                ))}
                            </div>
                        ))}
                    </>
                ) : (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", fontFamily: "sans-serif", fontSize: 12 }}>
                        No participants
                    </div>
                )}
            </div>
            {canControl && (
                // flexShrink:0 + an explicit minHeight keep this bar pinned at
                // the bottom regardless of how many rows the tile grid above
                // scrolls through - it's a sibling of the scrollable grid,
                // not inside it, so it was never actually part of the
                // scrolling region; the minHeight just guards against it
                // ever getting visually squeezed to 0 in a very short window.
                <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 0, padding: 0, minHeight: 38, background: "#0A1836", borderTop: "1px solid #1D3163", flexShrink: 0 }}>
                    <button
                        onClick={() => localParticipant.setMicrophoneEnabled(!micOn)}
                        title={micOn ? "Mute" : "Unmute"}
                        style={{ width: 46, height: 38, borderRadius: 0, border: "none", background: "transparent", color: micOn ? "#fff" : "#f87171", borderTop: `2px solid ${micOn ? "#F87B1B" : "transparent"}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                        {micOn ? <Microphone1 size={16} /> : <IconMicrophoneOff size={16} />}
                    </button>
                    <button
                        onClick={() => localParticipant.setCameraEnabled(!camOn)}
                        title={camOn ? "Turn off camera" : "Turn on camera"}
                        style={{ width: 46, height: 38, borderRadius: 0, border: "none", background: "transparent", color: camOn ? "#fff" : "#f87171", borderTop: `2px solid ${camOn ? "#F87B1B" : "transparent"}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                        {camOn ? <Video size={16} /> : <IconVideoOff size={16} />}
                    </button>
                    <button
                        onClick={() => { void localParticipant.setScreenShareEnabled(!screenOn).catch(() => {}); }}
                        title={screenOn ? "Stop sharing screen" : "Share screen"}
                        style={{ width: 46, height: 38, borderRadius: 0, border: "none", background: "transparent", color: "#fff", borderTop: `2px solid ${screenOn ? "#F87B1B" : "transparent"}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                        {screenOn ? <IconScreenShareOff size={16} /> : <IconScreenShare size={16} />}
                    </button>
                    {onLeave && (
                        <button
                            onClick={handleLeaveClick}
                            style={{ width: 46, height: 38, borderRadius: 0, border: "none", background: "transparent", color: "#f87171", borderTop: "2px solid transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                        >
                            <IconPhoneOff size={16} />
                        </button>
                    )}
                </div>
            )}
        </div>,
        pipWindow.document.body,
    );
}

export default TabPip;
