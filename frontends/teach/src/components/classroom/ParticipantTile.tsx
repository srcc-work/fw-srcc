"use client";

import React from "react";
import { Track } from "livekit-client";
import {
    useTracks,
    useParticipants,
    VideoTrack,
    AudioTrack,
    useIsSpeaking,
    useConnectionQualityIndicator,
} from "@livekit/components-react";
import { ConnectionQuality } from "livekit-client";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Video, Volume1 } from "@tailgrids/icons";
import {
    VideoOff as IconVideoOff,
    VolumeOff as IconVolumeOff,
    MicrophoneOff as IconMicrophoneOff,
} from "@/components/icons/ClassroomIcons";
import AudioWaveform from "../AudioWaveform";
import { shortId } from "@/lib/shortId";

// Identity is always `${userId}-role` (see canPublish/JWT identity minting) -
// strip the role suffix to recover the real user id for the ID badge.
const identityToUserId = (identity: string) => identity.replace(/-(teacher|student|admin)$/i, "");
const identityToRole = (identity: string): "teacher" | "student" | "admin" => {
    const m = identity.match(/-(teacher|student|admin)$/i);
    return (m ? m[1].toLowerCase() : "student") as "teacher" | "student" | "admin";
};

const ROW_BUTTON =
    "inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]";

function StatusTag({ tone, children, title }: { tone: "navy" | "danger" | "warn"; children: React.ReactNode; title?: string }) {
    const cls =
        tone === "danger" ? "bg-red-600 text-white" : tone === "warn" ? "bg-amber-500 text-white" : "bg-[#F87B1B] text-white";
    return (
        <span title={title} className={`shrink-0 rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
            {children}
        </span>
    );
}

// A roster row, not a video card: a fixed-size thumbnail on the left, identity
// and live status in the middle, and every per-participant control on the right
// (always visible, so touch users never need a hover state). Stage layout stays
// in the classroom shell - this is only the People list.
export const ParticipantTileItem = React.memo(
    ({
        participant,
        track,
        hasMic,
        isMicMuted = false,
        hasIncident,
        isPinned,
        colorScheme,
        displayName,
        userId,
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
        /** The participant's OWN mute state (reactive off LiveKit). */
        isMicMuted?: boolean;
        hasIncident: boolean;
        isPinned: boolean;
        colorScheme: string | undefined;
        displayName: string;
        /** Real user id (identity minus the `-role` suffix) - display-only shortId() badge. */
        userId: string;
        onClick: () => void;
        /** Host-only: clicking the display name opens their profile. Omit
         * entirely for the student-facing classroom, which has no such
         * affordance - the name renders as plain (non-clickable) text. */
        onProfileClick?: () => void;
        /** Teacher-only per-participant moderation controls. Omit for students/admin observers. */
        moderationActions?: React.ReactNode;
        /** Local-only mute (this viewer's own subscription, via
         * RemoteTrackPublication.setEnabled) - never touches the publisher's
         * actual publish state or the recording. Omitted for the local
         * participant's own row. */
        localVideoMuted?: boolean;
        localAudioMuted?: boolean;
        onToggleLocalVideoMute?: () => void;
        onToggleLocalAudioMute?: () => void;
    }) => {
        const isSpeaking = useIsSpeaking(participant);
        const { quality } = useConnectionQualityIndicator({ participant });
        const isPoorConnection = quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost;
        const showVideo = !!track && !localVideoMuted;
        const role = identityToRole(participant.identity || "");
        const isScreenRow = !hasMic && !!track && track.source === Track.Source.ScreenShare;

        const status = isScreenRow
            ? "Screen share"
            : hasMic
              ? isMicMuted
                  ? "Muted"
                  : isSpeaking
                    ? "Speaking"
                    : "Mic on"
              : track
                ? "Camera on"
                : "Camera off";

        return (
            <div
                onClick={onClick}
                className={`grid cursor-pointer grid-cols-[88px_minmax(0,1fr)] items-start gap-x-3 gap-y-2 border-b border-room-line px-3 py-2.5 transition-colors hover:bg-room-raised ${
                    isPinned ? "bg-room-raised" : ""
                }`}
            >
                <div
                    className={`roster-thumb relative aspect-video w-[88px] overflow-hidden rounded-md border bg-room-bg ${
                        isSpeaking && hasMic && !isMicMuted ? "border-[#F87B1B]" : "border-room-line"
                    }`}
                >
                    {showVideo ? (
                        <div data-lk-theme={colorScheme as any} className="h-full w-full">
                            <VideoTrack trackRef={track} style={{ display: "block", width: "100%", height: "100%", objectFit: track.source === Track.Source.ScreenShare ? "contain" : "cover" }} />
                        </div>
                    ) : (
                        <span className="flex h-full w-full items-center justify-center text-base font-semibold text-room-fg">
                            {displayName.charAt(0).toUpperCase()}
                        </span>
                    )}
                </div>

                <div className="min-w-0">
                    <div className="flex min-w-0 items-baseline gap-1.5">
                        <span
                            className={`truncate text-sm font-medium text-white ${
                                onProfileClick ? "cursor-pointer hover:text-[#F87B1B] hover:underline" : ""
                            }`}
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
                        <span className="shrink-0 font-mono text-[10px] text-room-muted">[{shortId(userId)}]</span>
                    </div>
                    <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-room-muted">
                        {hasMic && !isMicMuted && (
                            <AudioWaveform isSpeaking={isSpeaking} size="sm" color={isSpeaking ? "#F87B1B" : "#94a3b8"} />
                        )}
                        {hasMic && isMicMuted && <IconMicrophoneOff size={12} className="shrink-0 text-room-muted" />}
                        <span className={isSpeaking && hasMic && !isMicMuted ? "font-semibold text-room-fg" : ""}>{status}</span>
                        {role !== "student" && !isScreenRow && <StatusTag tone="navy">{role}</StatusTag>}
                        {isPinned && <StatusTag tone="navy">Pinned</StatusTag>}
                        {hasIncident && (
                            <StatusTag tone="danger" title="Recording may be incomplete for this participant">
                                Recording lost
                            </StatusTag>
                        )}
                        {isPoorConnection && !hasIncident && (
                            <StatusTag tone="warn" title="Participant has a poor internet connection">
                                Poor connection
                            </StatusTag>
                        )}
                    </div>
                </div>

                <div className="col-span-2 flex flex-wrap items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    {onToggleLocalVideoMute && (
                        <button
                            type="button"
                            aria-pressed={!!localVideoMuted}
                            aria-label={localVideoMuted ? "Show their video (only for you)" : "Hide their video (only for you)"}
                            title={localVideoMuted ? "Show their video (only for you)" : "Hide their video (only for you)"}
                            onClick={onToggleLocalVideoMute}
                            className={`${ROW_BUTTON} ${
                                localVideoMuted
                                    ? "border-red-600 bg-red-600 text-white"
                                    : "border-room-line text-room-muted hover:border-white hover:text-room-fg"
                            }`}
                        >
                            {localVideoMuted ? <IconVideoOff size={14} /> : <Video size={14} />}
                        </button>
                    )}
                    {onToggleLocalAudioMute && (
                        <button
                            type="button"
                            aria-pressed={!!localAudioMuted}
                            aria-label={localAudioMuted ? "Unmute them (only for you)" : "Mute them (only for you)"}
                            title={localAudioMuted ? "Unmute them (only for you)" : "Mute them (only for you)"}
                            onClick={onToggleLocalAudioMute}
                            className={`${ROW_BUTTON} ${
                                localAudioMuted
                                    ? "border-red-600 bg-red-600 text-white"
                                    : "border-room-line text-room-muted hover:border-white hover:text-room-fg"
                            }`}
                        >
                            {localAudioMuted ? <IconVolumeOff size={14} /> : <Volume1 size={14} />}
                        </button>
                    )}
                    {moderationActions}
                    <button
                        type="button"
                        aria-pressed={isPinned}
                        aria-label={isPinned ? "Unpin from stage" : "Pin to stage"}
                        title={isPinned ? "Unpin from stage" : "Pin to stage"}
                        onClick={onClick}
                        className={`${ROW_BUTTON} ${
                            isPinned
                                ? "border-[#F87B1B] bg-[#F87B1B] text-white"
                                : "border-room-line text-room-muted hover:border-white hover:text-room-fg"
                        }`}
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill={isPinned ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                            <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                        </svg>
                    </button>
                </div>
            </div>
        );
    },
);
ParticipantTileItem.displayName = "ParticipantTileItem";

// Screenshares are pinned/unpinned as their own People-tab entry, distinct
// from that same participant's camera row (they can share both at once) -
// this suffix keeps the pin key a single string (no prop-shape change needed
// anywhere pinnedIdentity is threaded through) while staying unambiguous.
const SCREEN_PIN_SUFFIX = "::screen";
export const screenPinKey = (identity: string) => `${identity}${SCREEN_PIN_SUFFIX}`;
export const isScreenPinKey = (id: string | null) => !!id && id.endsWith(SCREEN_PIN_SUFFIX);
export const identityFromPinKey = (id: string) => (isScreenPinKey(id) ? id.slice(0, -SCREEN_PIN_SUFFIX.length) : id);

function GroupHead({ label, count }: { label: string; count: number }) {
    return (
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-room-line bg-room-surface px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-room-muted">
            <span>{label}</span>
            <span className="tabular-nums text-room-muted">{count}</span>
        </div>
    );
}

export function VerticalVideoLayout({
    pinnedIdentity,
    onPin,
    onProfileClick,
    incidents,
    renderModerationActions,
}: {
    pinnedIdentity: string | null;
    onPin: (id: string | null) => void;
    /** Host-only: omit for the student-facing classroom (no profile popup there).
     * `role` is derived from the identity suffix (teacher/student/admin);
     * `name` is the LiveKit display name, computed server-side. */
    onProfileClick?: (id: string, role: string, name: string) => void;
    incidents: string[];
    /** Teacher-only: render per-participant moderation controls for a given
     * participant. Omit for the student-facing classroom. */
    renderModerationActions?: (participant: any) => React.ReactNode;
}) {
    const participants = useParticipants();
    const tracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }], { onlySubscribed: false });
    const micTracks = useTracks([{ source: Track.Source.Microphone, withPlaceholder: false }], { onlySubscribed: false });
    // Each active screenshare gets its own pinnable People-tab row - a
    // screen-sharing participant (especially with camera off) must be
    // seeable/pinnable outside the main pane.
    const screenTracks = useTracks([{ source: Track.Source.ScreenShare, withPlaceholder: false }], { onlySubscribed: false });
    const audioTracks = micTracks;
    const { colorScheme } = useMantineColorScheme();

    // Local-only mute of someone else's video/audio - real
    // RemoteTrackPublication.setEnabled(false), stops just this viewer from
    // receiving that one track. Never touches the publisher's actual publish
    // state, so every other viewer (and the recording) is unaffected.
    const [mutedVideo, setMutedVideo] = React.useState<Set<string>>(new Set());
    const [mutedAudio, setMutedAudio] = React.useState<Set<string>>(new Set());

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

    const renderRow = (participant: any) => {
        const track = tracks.find((t) => t.participant.identity === participant.identity);
        const micTrack = micTracks.find((t) => t.participant.identity === participant.identity);
        const hasMic = !!micTrack;
        // A published mic track isn't necessarily live - this is the
        // participant's OWN mute state, reactive off LiveKit.
        const isMicMuted = !!micTrack?.publication?.isMuted;
        const isPinned = pinnedIdentity === participant.identity;
        const displayName = participant.name || participant.identity;
        return (
            <ParticipantTileItem
                key={participant.identity}
                participant={participant}
                track={track}
                hasMic={hasMic}
                isMicMuted={isMicMuted}
                hasIncident={incidents.includes(participant.identity)}
                isPinned={isPinned}
                colorScheme={colorScheme as any}
                displayName={displayName}
                userId={identityToUserId(participant.identity)}
                onClick={() => onPin(isPinned ? null : participant.identity)}
                onProfileClick={
                    onProfileClick
                        ? () => onProfileClick(identityToUserId(participant.identity), identityToRole(participant.identity), displayName)
                        : undefined
                }
                moderationActions={renderModerationActions?.(participant)}
                localVideoMuted={mutedVideo.has(participant.identity)}
                localAudioMuted={mutedAudio.has(participant.identity)}
                onToggleLocalVideoMute={!participant.isLocal && track ? () => toggleLocalMute(participant.identity, "video") : undefined}
                onToggleLocalAudioMute={!participant.isLocal && hasMic ? () => toggleLocalMute(participant.identity, "audio") : undefined}
            />
        );
    };

    const byRole = (role: "teacher" | "student" | "admin") =>
        participants.filter((p) => identityToRole(p.identity) === role);
    const teachers = byRole("teacher");
    const students = byRole("student");
    const observers = byRole("admin");

    return (
        <div className="absolute inset-0 flex h-full w-full flex-col">
            <div className="flex-grow overflow-y-auto">
                {participants.length === 0 && screenTracks.length === 0 && (
                    <div className="p-6 text-center text-sm text-room-muted">No one has joined yet.</div>
                )}
                {screenTracks.length > 0 && (
                    <section>
                        <GroupHead label="Shared screens" count={screenTracks.length} />
                        {screenTracks.map((t) => {
                            const identity = t.participant.identity;
                            const pinKey = screenPinKey(identity);
                            const isPinned = pinnedIdentity === pinKey;
                            return (
                                <ParticipantTileItem
                                    key={`screen-${identity}`}
                                    participant={t.participant}
                                    track={t}
                                    hasMic={false}
                                    hasIncident={false}
                                    isPinned={isPinned}
                                    colorScheme={colorScheme as any}
                                    displayName={`${t.participant.name || identity} - Screen`}
                                    userId={identityToUserId(identity)}
                                    onClick={() => onPin(isPinned ? null : pinKey)}
                                />
                            );
                        })}
                    </section>
                )}
                {teachers.length > 0 && (
                    <section>
                        <GroupHead label="Teacher" count={teachers.length} />
                        {teachers.map(renderRow)}
                    </section>
                )}
                {students.length > 0 && (
                    <section>
                        <GroupHead label="Students" count={students.length} />
                        {students.map(renderRow)}
                    </section>
                )}
                {observers.length > 0 && (
                    <section>
                        <GroupHead label="Observers" count={observers.length} />
                        {observers.map(renderRow)}
                    </section>
                )}
            </div>
            {audioTracks
                .filter((t) => !t.participant.isLocal && t.publication !== undefined)
                .map((t) => (
                    <AudioTrack key={`audio-${t.participant.identity}`} trackRef={t as any} />
                ))}
        </div>
    );
}
