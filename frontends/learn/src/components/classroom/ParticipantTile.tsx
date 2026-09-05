"use client";

import React from "react";
import { Track } from "livekit-client";
import {
    useTracks,
    useParticipants,
    ParticipantTile as LKParticipantTile,
    AudioTrack,
    useIsSpeaking,
    useConnectionQualityIndicator,
} from "@livekit/components-react";
import { ConnectionQuality } from "livekit-client";
import { useMantineColorScheme } from "@mantine/core";
import { IconAlertTriangle, IconVideo, IconVideoOff, IconVolume, IconVolumeOff, IconWifiOff } from "@tabler/icons-react";
import AudioWaveform from "../AudioWaveform";
import { shortId } from "@/lib/shortId";

// Extracted as-is from TeacherClassroom.tsx (pure refactor, zero behavior
// change) so it can be shared with StudentClassroom.tsx and be the
// attachment point for per-participant moderation controls (mute/kick).
export const ParticipantTileItem = React.memo(
    ({
        participant,
        track,
        hasMic,
        hasIncident,
        isPinned,
        isHovered,
        colorScheme,
        displayName,
        onMouseEnter,
        onMouseLeave,
        onClick,
        onProfileClick,
        moderationActions,
        localVideoMuted,
        localAudioMuted,
        onToggleLocalVideoMute,
        onToggleLocalAudioMute,
    }: {
        participant: any;
        track: any;
        hasMic: boolean;
        hasIncident: boolean;
        isPinned: boolean;
        isHovered: boolean;
        colorScheme: string | undefined;
        displayName: string;
        onMouseEnter: () => void;
        onMouseLeave: () => void;
        onClick: () => void;
        /** Host-only: clicking the display name opens their profile. Omit
         * entirely for the student-facing classroom, which has no such
         * affordance — the name renders as plain (non-clickable) text. */
        onProfileClick?: () => void;
        /** Teacher-only per-participant moderation buttons (mute/kick/restrict).
         * Omit entirely for the student-facing classroom. */
        moderationActions?: React.ReactNode;
        /** Local-only mute (this viewer's own subscription, via
         * RemoteTrackPublication.setEnabled) — never touches the publisher's
         * actual publish state or the recording. Omitted for the local
         * participant's own tile. */
        localVideoMuted?: boolean;
        localAudioMuted?: boolean;
        onToggleLocalVideoMute?: () => void;
        onToggleLocalAudioMute?: () => void;
    }) => {
        const isSpeaking = useIsSpeaking(participant);
        const { quality } = useConnectionQualityIndicator({ participant });
        const isPoorConnection = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
        const showVideo = !!track && !localVideoMuted;
        // Identity is always `${user.id}-role` — admin/parent observers never
        // publish, so this suffix is the only reliable, JWT-derived signal for
        // the badge (never trust displayName, which a client could spoof).
        const isAdmin = /-admin$/i.test(participant.identity || "");
        const isParent = /-parent$/i.test(participant.identity || "");
        const rawUserId = (participant.identity || "").replace(/-(teacher|student|admin|parent)$/i, "");
        return (
            <div
                className="relative rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 cursor-pointer"
                onMouseEnter={onMouseEnter}
                onMouseLeave={onMouseLeave}
                onClick={onClick}
            >
                {showVideo ? (
                    <div
                        data-lk-theme={colorScheme as any}
                        style={{ width: "100%" }}
                    >
                        <LKParticipantTile
                            trackRef={track}
                            style={{
                                display: "block",
                                width: "100%",
                                aspectRatio: "16/9",
                            }}
                        />
                    </div>
                ) : (
                    <div className="w-full flex items-center gap-3 px-3 py-2.5 bg-slate-100 dark:bg-slate-800/60">
                        <div className="relative w-10 h-10 shrink-0 rounded-full bg-slate-400 dark:bg-slate-600 flex items-center justify-center text-white font-bold text-sm">
                            {displayName.charAt(0).toUpperCase()}
                            {hasMic && isSpeaking && (
                                <span className="absolute inset-0 rounded-full ring-2 ring-emerald-400 animate-pulse" />
                            )}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                    className={
                                        onProfileClick
                                            ? "truncate text-slate-800 dark:text-white text-xs font-medium hover:text-sky-600 hover:underline cursor-pointer"
                                            : "truncate text-slate-800 dark:text-white text-xs font-medium"
                                    }
                                    onClick={
                                        onProfileClick
                                            ? (e) => {
                                                  e.stopPropagation();
                                                  onProfileClick();
                                              }
                                            : undefined
                                    }
                                >
                                    {displayName}
                                </span>
                                <span className="shrink-0 text-[9px] font-mono text-slate-400 dark:text-slate-500">
                                    [{shortId(rawUserId)}]
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px]">
                                {hasMic && (
                                    <AudioWaveform
                                        isSpeaking={isSpeaking}
                                        size="sm"
                                        color={isSpeaking ? "#34d399" : "#94a3b8"}
                                    />
                                )}
                                {hasMic
                                    ? isSpeaking
                                        ? "Speaking…"
                                        : "Mic on"
                                    : "Camera off"}
                            </div>
                        </div>
                    </div>
                )}

                {hasIncident && (
                    <div
                        className="absolute top-2 left-2 flex items-center gap-1 bg-red-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full"
                        title="Recording may be incomplete for this participant"
                    >
                        <IconAlertTriangle size={11} /> Recording Lost
                    </div>
                )}

                {isPoorConnection && !hasIncident && (
                    <div
                        className="absolute top-2 left-2 flex items-center gap-1 bg-yellow-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full"
                        title="Participant has a poor internet connection"
                    >
                        <IconWifiOff size={11} /> Poor Connection
                    </div>
                )}

                {isHovered && (onToggleLocalVideoMute || onToggleLocalAudioMute) && (
                    <div className={`absolute ${hasIncident || isPoorConnection ? "top-9" : "top-2"} left-2 flex items-center gap-1`}>
                        {onToggleLocalVideoMute && (
                            <button
                                type="button"
                                title={localVideoMuted ? "Show their video (only for you)" : "Hide their video (only for you)"}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleLocalVideoMute();
                                }}
                                className={`rounded-full p-1.5 transition-colors ${localVideoMuted ? "bg-rose-500/90 text-white" : "bg-black/60 text-white hover:bg-black/75"}`}
                            >
                                {localVideoMuted ? <IconVideoOff size={13} /> : <IconVideo size={13} />}
                            </button>
                        )}
                        {onToggleLocalAudioMute && (
                            <button
                                type="button"
                                title={localAudioMuted ? "Unmute them (only for you)" : "Mute them (only for you)"}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleLocalAudioMute();
                                }}
                                className={`rounded-full p-1.5 transition-colors ${localAudioMuted ? "bg-rose-500/90 text-white" : "bg-black/60 text-white hover:bg-black/75"}`}
                            >
                                {localAudioMuted ? <IconVolumeOff size={13} /> : <IconVolume size={13} />}
                            </button>
                        )}
                    </div>
                )}

                {(isHovered || isPinned) && (
                    <div className="absolute top-2 right-2 flex items-center gap-1">
                        {isHovered && moderationActions}
                        <div className="bg-black/60 text-white rounded-full p-1.5 transition-all">
                            {isPinned ? (
                                <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="currentColor"
                                >
                                    <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                                </svg>
                            ) : (
                                <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                                </svg>
                            )}
                        </div>
                    </div>
                )}
                {isPinned && (
                    <div className="absolute bottom-1.5 sm:bottom-2 left-1.5 sm:left-2 bg-indigo-500 text-white text-[8px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full">
                        Pinned
                    </div>
                )}
                {isAdmin && (
                    <div className="absolute bottom-1.5 sm:bottom-2 right-1.5 sm:right-2 bg-violet-600 text-white text-[8px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full">
                        Admin
                    </div>
                )}
                {isParent && (
                    <div className="absolute bottom-1.5 sm:bottom-2 right-1.5 sm:right-2 bg-teal-600 text-white text-[8px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full">
                        Parent
                    </div>
                )}
            </div>
        );
    },
);
ParticipantTileItem.displayName = "ParticipantTileItem";

// Screenshares are pinned/unpinned as their own People-tab entry, distinct
// from that same participant's camera tile (they can share both at once) —
// this suffix keeps the pin key a single string while staying unambiguous.
const SCREEN_PIN_SUFFIX = "::screen";
export const screenPinKey = (identity: string) => `${identity}${SCREEN_PIN_SUFFIX}`;
export const isScreenPinKey = (id: string | null) => !!id && id.endsWith(SCREEN_PIN_SUFFIX);
export const identityFromPinKey = (id: string) => isScreenPinKey(id) ? id.slice(0, -SCREEN_PIN_SUFFIX.length) : id;

export function VerticalVideoLayout({
    pinnedIdentity,
    onPin,
    onProfileClick,
    incidents,
    renderModerationActions,
}: {
    pinnedIdentity: string | null;
    onPin: (id: string | null) => void;
    /** Host-only: omit for the student-facing classroom (no profile popup there). */
    onProfileClick?: (id: string) => void;
    incidents: string[];
    /** Teacher-only: render per-participant moderation buttons for a given
     * participant identity. Omit for the student-facing classroom. */
    renderModerationActions?: (participant: any) => React.ReactNode;
}) {
    const participants = useParticipants();
    const tracks = useTracks(
        [{ source: Track.Source.Camera, withPlaceholder: false }],
        { onlySubscribed: false },
    );
    const micTracks = useTracks(
        [{ source: Track.Source.Microphone, withPlaceholder: false }],
        { onlySubscribed: false },
    );
    // Each active screenshare gets its own pinnable People-tab row.
    const screenTracks = useTracks(
        [{ source: Track.Source.ScreenShare, withPlaceholder: false }],
        { onlySubscribed: false },
    );
    const audioTracks = micTracks;
    const { colorScheme } = useMantineColorScheme();
    const [hoveredId, setHoveredId] = React.useState<string | null>(null);

    // Local-only mute — see ParticipantTileItem's doc comment.
    const [mutedVideo, setMutedVideo] = React.useState<Set<string>>(new Set());
    const [mutedAudio, setMutedAudio] = React.useState<Set<string>>(new Set());

    const getTrackForParticipant = React.useCallback(
        (identity: string) =>
            tracks.find((t) => t.participant.identity === identity),
        [tracks],
    );

    const toggleLocalVideoMute = React.useCallback((identity: string) => {
        setMutedVideo((prev) => {
            const next = new Set(prev);
            const nextMuted = !next.has(identity);
            const track = tracks.find((t) => t.participant.identity === identity);
            if (track?.publication && typeof (track.publication as any).setEnabled === "function") {
                (track.publication as any).setEnabled(!nextMuted);
            }
            if (nextMuted) next.add(identity);
            else next.delete(identity);
            return next;
        });
    }, [tracks]);

    const toggleLocalAudioMute = React.useCallback((identity: string) => {
        setMutedAudio((prev) => {
            const next = new Set(prev);
            const nextMuted = !next.has(identity);
            const track = micTracks.find((t) => t.participant.identity === identity);
            if (track?.publication && typeof (track.publication as any).setEnabled === "function") {
                (track.publication as any).setEnabled(!nextMuted);
            }
            if (nextMuted) next.add(identity);
            else next.delete(identity);
            return next;
        });
    }, [micTracks]);

    return (
        <div className="flex flex-col h-full w-full absolute inset-0">
            <div className="flex-grow overflow-y-auto p-3">
                <div className="flex flex-col gap-2 lg:gap-3">
                    {participants.map((participant) => {
                        const track = getTrackForParticipant(
                            participant.identity,
                        );
                        const hasMic = micTracks.some(
                            (t) =>
                                t.participant.identity ===
                                participant.identity,
                        );
                        const hasIncident = incidents.includes(
                            participant.identity,
                        );
                        const isPinned =
                            pinnedIdentity === participant.identity;
                        const isHovered = hoveredId === participant.identity;
                        const displayName =
                            participant.name || participant.identity;

                        return (
                            <ParticipantTileItem
                                key={participant.identity}
                                participant={participant}
                                track={track}
                                hasMic={hasMic}
                                hasIncident={hasIncident}
                                isPinned={isPinned}
                                isHovered={isHovered}
                                colorScheme={colorScheme as any}
                                displayName={displayName}
                                onMouseEnter={() =>
                                    setHoveredId(participant.identity)
                                }
                                onMouseLeave={() => setHoveredId(null)}
                                onClick={() =>
                                    onPin(
                                        isPinned ? null : participant.identity,
                                    )
                                }
                                onProfileClick={
                                    onProfileClick
                                        ? () => {
                                              // Participant identity is user_id-role. We extract the full UUID user id.
                                              const idPart = participant.identity
                                                  .replace(/-teacher$/i, "")
                                                  .replace(/-student$/i, "")
                                                  .replace(/-admin$/i, "")
                                                  .replace(/-parent$/i, "");
                                              onProfileClick(idPart);
                                          }
                                        : undefined
                                }
                                moderationActions={renderModerationActions?.(participant)}
                                localVideoMuted={mutedVideo.has(participant.identity)}
                                localAudioMuted={mutedAudio.has(participant.identity)}
                                onToggleLocalVideoMute={!participant.isLocal && track ? () => toggleLocalVideoMute(participant.identity) : undefined}
                                onToggleLocalAudioMute={!participant.isLocal && hasMic ? () => toggleLocalAudioMute(participant.identity) : undefined}
                            />
                        );
                    })}
                    {participants.length === 0 && (
                        <div className="text-slate-400 dark:text-slate-500 text-xs lg:text-sm p-4 text-center mt-10">
                            No participants yet...
                        </div>
                    )}
                    {screenTracks.map((t) => {
                        const identity = t.participant.identity;
                        const pinKey = screenPinKey(identity);
                        const isPinned = pinnedIdentity === pinKey;
                        const isHovered = hoveredId === pinKey;
                        const displayName = `${t.participant.name || identity} · Screen`;
                        return (
                            <ParticipantTileItem
                                key={`screen-${identity}`}
                                participant={t.participant}
                                track={t}
                                hasMic={false}
                                hasIncident={false}
                                isPinned={isPinned}
                                isHovered={isHovered}
                                colorScheme={colorScheme as any}
                                displayName={displayName}
                                onMouseEnter={() => setHoveredId(pinKey)}
                                onMouseLeave={() => setHoveredId(null)}
                                onClick={() => onPin(isPinned ? null : pinKey)}
                            />
                        );
                    })}
                </div>
            </div>
            {audioTracks
                .filter(
                    (t) =>
                        !t.participant.isLocal && t.publication !== undefined,
                )
                .map((t) => (
                    <AudioTrack
                        key={`audio-${t.participant.identity}`}
                        trackRef={t as any}
                    />
                ))}
        </div>
    );
}
