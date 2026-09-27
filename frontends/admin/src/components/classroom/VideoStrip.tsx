"use client";

import React from "react";
import { Track, ConnectionQuality } from "livekit-client";
import {
    useTracks,
    useParticipants,
    VideoTrack,
    AudioTrack,
    useIsSpeaking,
    useConnectionQualityIndicator,
} from "@livekit/components-react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Video, Volume1 } from "@tailgrids/icons";
import {
    VideoOff as IconVideoOff,
    VolumeOff as IconVolumeOff,
    MicrophoneOff as IconMicrophoneOff,
} from "@/components/icons/ClassroomIcons";
import { screenPinKey } from "./ParticipantTile";

// Always-visible, Meet-style camera rail: a narrow column of small video
// tiles straight on the window background (a horizontal row on phones), no
// card, tab or roster chrome. Tapping a tile opens a small control tray under
// it (pin, local mute, profile, moderation) so per-participant actions never
// need hover and never crowd the tile itself.

const identityToUserId = (identity: string) => identity.replace(/-(teacher|student|admin)$/i, "");
const identityToRole = (identity: string): "teacher" | "student" | "admin" => {
    const m = identity.match(/-(teacher|student|admin)$/i);
    return (m ? m[1].toLowerCase() : "student") as "teacher" | "student" | "admin";
};

const TRAY_BTN =
    "inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]";
const TRAY_IDLE = "border-room-line text-room-muted hover:text-room-fg";
const TRAY_ON = "border-red-600 bg-red-600 text-white";
const TRAY_PIN = "border-[#F87B1B] bg-[#F87B1B] text-white";

function PinGlyph({ filled }: { filled: boolean }) {
    return (
        <svg width="13" height="13" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
        </svg>
    );
}

export interface StripTileViewProps {
    /** Video element or placeholder content (fills the tile). */
    media: React.ReactNode;
    displayName: string;
    isScreen?: boolean;
    hasMic?: boolean;
    isMicMuted?: boolean;
    hasIncident?: boolean;
    poor?: boolean;
    speaking?: boolean;
    isPinned?: boolean;
    expanded: boolean;
    onToggle: () => void;
    tray: React.ReactNode;
}

/** Presentational tile - no LiveKit hooks, so it can be rendered from mocks. */
export function StripTileView({
    media,
    displayName,
    isScreen = false,
    hasMic = false,
    isMicMuted = false,
    hasIncident = false,
    poor = false,
    speaking = false,
    isPinned = false,
    expanded,
    onToggle,
    tray,
}: StripTileViewProps) {
    return (
        <div role="listitem" className="w-[132px] shrink-0 lg:w-full">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={expanded}
                aria-label={`${displayName}${isScreen ? " screen" : ""} - open controls`}
                className={`relative block aspect-video w-full overflow-hidden rounded-xl border-2 bg-room-surface text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#F87B1B] ${
                    speaking ? "border-[#F87B1B]" : isPinned ? "border-room-fg" : "border-room-line hover:border-room-line-hover"
                }`}
            >
                {media}
                <span className="absolute inset-x-1 bottom-1 flex items-center">
                    <span className="min-w-0 truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {displayName}
                        {isScreen ? " (screen)" : ""}
                    </span>
                </span>
                <span className="absolute right-1 top-1 flex items-center gap-1">
                    {hasIncident && <span title="Recording may be incomplete" className="h-2.5 w-2.5 rounded-full bg-red-600" />}
                    {poor && !hasIncident && <span title="Poor connection" className="h-2.5 w-2.5 rounded-full bg-amber-500" />}
                    {hasMic && isMicMuted && (
                        <span title="Muted" className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white">
                            <IconMicrophoneOff size={11} />
                        </span>
                    )}
                    {isPinned && (
                        <span title="Pinned" className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F87B1B] text-white">
                            <PinGlyph filled />
                        </span>
                    )}
                </span>
            </button>
            {expanded && <div className="mt-1.5 flex flex-wrap items-center gap-1">{tray}</div>}
        </div>
    );
}

export function TileInitial({ name }: { name: string }) {
    return (
        <span className="dark flex h-full w-full items-center justify-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-room-line text-sm font-semibold text-room-fg">{name.charAt(0).toUpperCase()}</span>
        </span>
    );
}

const StripTile = React.memo(function StripTile({
    participant,
    track,
    isScreen,
    hasMic,
    isMicMuted,
    hasIncident,
    isPinned,
    colorScheme,
    displayName,
    expanded,
    onToggle,
    tray,
}: {
    participant: any;
    track: any;
    isScreen: boolean;
    hasMic: boolean;
    isMicMuted: boolean;
    hasIncident: boolean;
    isPinned: boolean;
    colorScheme: string | undefined;
    displayName: string;
    expanded: boolean;
    onToggle: () => void;
    tray: React.ReactNode;
}) {
    const isSpeaking = useIsSpeaking(participant);
    const { quality } = useConnectionQualityIndicator({ participant });
    const poor = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
    return (
        <StripTileView
            media={
                track ? (
                    <div data-lk-theme={colorScheme as any} className="dark h-full w-full">
                        <VideoTrack trackRef={track} style={{ display: "block", width: "100%", height: "100%", objectFit: track.source === Track.Source.ScreenShare ? "contain" : "cover" }} />
                    </div>
                ) : (
                    <TileInitial name={displayName} />
                )
            }
            displayName={displayName}
            isScreen={isScreen}
            hasMic={hasMic}
            isMicMuted={isMicMuted}
            hasIncident={hasIncident}
            poor={poor}
            speaking={isSpeaking && hasMic && !isMicMuted && !isScreen}
            isPinned={isPinned}
            expanded={expanded}
            onToggle={onToggle}
            tray={tray}
        />
    );
});

export interface VideoStripProps {
    pinnedIdentity: string | null;
    onPin: (id: string | null) => void;
    /** Host-only: open a participant's profile. */
    onProfileClick?: (id: string, role: string, name: string) => void;
    incidents: string[];
    /** Teacher-only per-participant moderation controls. */
    renderModerationActions?: (participant: any) => React.ReactNode;
}

export function VideoStrip({ pinnedIdentity, onPin, onProfileClick, incidents, renderModerationActions }: VideoStripProps) {
    const participants = useParticipants();
    const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }], { onlySubscribed: false });
    const micTracks = useTracks([{ source: Track.Source.Microphone, withPlaceholder: false }], { onlySubscribed: false });
    const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }], { onlySubscribed: false });
    const { colorScheme } = useMantineColorScheme();
    const [expanded, setExpanded] = React.useState<string | null>(null);
    const [mutedVideo, setMutedVideo] = React.useState<Set<string>>(new Set());
    const [mutedAudio, setMutedAudio] = React.useState<Set<string>>(new Set());

    // Local-only mute of someone else's track: this viewer's subscription
    // only, never the publisher's state or the recording.
    const toggleLocalMute = React.useCallback(
        (identity: string, source: "video" | "audio") => {
            const setter = source === "video" ? setMutedVideo : setMutedAudio;
            const pool = source === "video" ? tracks : micTracks;
            setter((prev) => {
                const next = new Set(prev);
                const nextMuted = !next.has(identity);
                const t = pool.find((x) => x.participant.identity === identity);
                if (t?.publication && typeof (t.publication as any).setEnabled === "function") {
                    (t.publication as any).setEnabled(!nextMuted);
                }
                if (nextMuted) next.add(identity);
                else next.delete(identity);
                return next;
            });
        },
        [tracks, micTracks],
    );

    const rank = (identity: string) => ({ teacher: 0, student: 1, admin: 2 })[identityToRole(identity)];
    const sorted = [...participants].sort((a, b) => rank(a.identity) - rank(b.identity));

    const renderTile = (participant: any) => {
        const identity: string = participant.identity;
        const cam = tracks.find((t) => t.participant.identity === identity);
        const micTrack = micTracks.find((t) => t.participant.identity === identity);
        const isPinned = pinnedIdentity === identity;
        const displayName = participant.name || identity;
        const isOpen = expanded === identity;
        const videoHidden = mutedVideo.has(identity);
        const audioHidden = mutedAudio.has(identity);
        return (
            <StripTile
                key={identity}
                participant={participant}
                track={videoHidden ? undefined : cam}
                isScreen={false}
                hasMic={!!micTrack}
                isMicMuted={!!micTrack?.publication?.isMuted}
                hasIncident={incidents.includes(identity)}
                isPinned={isPinned}
                colorScheme={colorScheme as any}
                displayName={displayName}
                expanded={isOpen}
                onToggle={() => setExpanded(isOpen ? null : identity)}
                tray={
                    <>
                        <button
                            type="button"
                            aria-pressed={isPinned}
                            title={isPinned ? "Unpin from stage" : "Pin to stage"}
                            aria-label={isPinned ? "Unpin from stage" : "Pin to stage"}
                            onClick={() => onPin(isPinned ? null : identity)}
                            className={`${TRAY_BTN} ${isPinned ? TRAY_PIN : TRAY_IDLE}`}
                        >
                            <PinGlyph filled={isPinned} />
                        </button>
                        {!participant.isLocal && cam && (
                            <button
                                type="button"
                                aria-pressed={videoHidden}
                                title={videoHidden ? "Show their video (only for you)" : "Hide their video (only for you)"}
                                aria-label={videoHidden ? "Show their video (only for you)" : "Hide their video (only for you)"}
                                onClick={() => toggleLocalMute(identity, "video")}
                                className={`${TRAY_BTN} ${videoHidden ? TRAY_ON : TRAY_IDLE}`}
                            >
                                {videoHidden ? <IconVideoOff size={13} /> : <Video size={13} />}
                            </button>
                        )}
                        {!participant.isLocal && micTrack && (
                            <button
                                type="button"
                                aria-pressed={audioHidden}
                                title={audioHidden ? "Unmute them (only for you)" : "Mute them (only for you)"}
                                aria-label={audioHidden ? "Unmute them (only for you)" : "Mute them (only for you)"}
                                onClick={() => toggleLocalMute(identity, "audio")}
                                className={`${TRAY_BTN} ${audioHidden ? TRAY_ON : TRAY_IDLE}`}
                            >
                                {audioHidden ? <IconVolumeOff size={13} /> : <Volume1 size={13} />}
                            </button>
                        )}
                        {onProfileClick && (
                            <button
                                type="button"
                                title="View profile"
                                aria-label="View profile"
                                onClick={() => onProfileClick(identityToUserId(identity), identityToRole(identity), displayName)}
                                className={`${TRAY_BTN} ${TRAY_IDLE}`}
                            >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                                    <circle cx="12" cy="8" r="4" />
                                    <path d="M4 21a8 8 0 0 1 16 0" />
                                </svg>
                            </button>
                        )}
                        {renderModerationActions?.(participant)}
                    </>
                }
            />
        );
    };

    return (
        <div
            role="list"
            aria-label="Participants"
            className="flex w-full gap-2 max-lg:overflow-x-auto max-lg:pb-1 lg:h-full lg:flex-col lg:overflow-y-auto lg:pr-1"
        >
            {participants.length === 0 && screenTracks.length === 0 && <p className="px-1 py-2 text-xs text-room-muted">No one has joined yet.</p>}
            {screenTracks.map((t) => {
                const identity = t.participant.identity;
                const key = screenPinKey(identity);
                const isPinned = pinnedIdentity === key;
                const isOpen = expanded === key;
                return (
                    <StripTile
                        key={`screen-${identity}`}
                        participant={t.participant}
                        track={t}
                        isScreen
                        hasMic={false}
                        isMicMuted={false}
                        hasIncident={false}
                        isPinned={isPinned}
                        colorScheme={colorScheme as any}
                        displayName={t.participant.name || identity}
                        expanded={isOpen}
                        onToggle={() => setExpanded(isOpen ? null : key)}
                        tray={
                            <button
                                type="button"
                                aria-pressed={isPinned}
                                title={isPinned ? "Unpin from stage" : "Pin to stage"}
                                aria-label={isPinned ? "Unpin from stage" : "Pin to stage"}
                                onClick={() => onPin(isPinned ? null : key)}
                                className={`${TRAY_BTN} ${isPinned ? TRAY_PIN : TRAY_IDLE}`}
                            >
                                <PinGlyph filled={isPinned} />
                            </button>
                        }
                    />
                );
            })}
            {sorted.map(renderTile)}
            {micTracks
                .filter((t) => !t.participant.isLocal && t.publication !== undefined)
                .map((t) => (
                    <AudioTrack key={`audio-${t.participant.identity}`} trackRef={t as any} />
                ))}
        </div>
    );
}
