"use client";

import type { ReactNode } from "react";

interface ReplayerTransportProps {
    isPlaying: boolean;
    isBuffering: boolean;
    onTogglePlay: () => void;
    currentTime: number;
    totalDuration: number;
    onSeek: (seconds: number) => void;
    playbackSpeed: number;
    onSpeedChange: (speed: number) => void;
    formatTime: (seconds: number) => string;
    hoverFrac: number | null;
    hoverTime: number | null;
    onHover: (frac: number | null, seconds: number | null) => void;
    /** Optional extra controls at the far right of the control row. */
    trailing?: ReactNode;
}

const SPEEDS = [1, 1.5, 2];

/**
 * Timeline rail: a full-width scrubber on top, and one control row beneath it
 * (play, elapsed / total, speed segments, then `trailing`). The scrubber is a
 * native range input laid over a solid track + solid fill, so it stays
 * keyboard/touch accessible.
 */
export default function ReplayerTransport({
    isPlaying,
    isBuffering,
    onTogglePlay,
    currentTime,
    totalDuration,
    onSeek,
    playbackSpeed,
    onSpeedChange,
    formatTime,
    hoverFrac,
    hoverTime,
    onHover,
    trailing,
}: ReplayerTransportProps) {
    const pct = totalDuration > 0 ? Math.min(100, Math.max(0, (currentTime / totalDuration) * 100)) : 0;

    return (
        <div className="flex flex-col gap-3">
            <div className="relative h-5 flex items-center">
                {hoverFrac !== null && !isBuffering && (
                    <div
                        className="absolute bottom-full mb-1 -translate-x-1/2 px-2 py-1 rounded-md bg-[#F87B1B] text-white text-[10px] font-bold pointer-events-none whitespace-nowrap z-10"
                        style={{ left: `${hoverFrac * 100}%` }}
                    >
                        {formatTime(hoverTime ?? 0)}
                    </div>
                )}
                <div className="absolute inset-x-0 h-2 rounded-full bg-room-line overflow-hidden pointer-events-none">
                    <div className="h-full bg-[#F87B1B]" style={{ width: `${pct}%` }} />
                </div>
                <input
                    type="range"
                    aria-label="Seek"
                    min={0}
                    max={totalDuration}
                    step={0.1}
                    value={currentTime}
                    disabled={isBuffering}
                    onChange={(e) => onSeek(parseFloat(e.target.value))}
                    onMouseMove={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                        onHover(frac, frac * totalDuration);
                    }}
                    onMouseLeave={() => onHover(null, null)}
                    className="relative w-full h-5 appearance-none bg-transparent cursor-pointer disabled:cursor-wait disabled:opacity-60 outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] rounded-full [&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#F87B1B] [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#F87B1B]"
                />
            </div>

            <div className="flex items-center gap-3">
                <button
                    type="button"
                    onClick={onTogglePlay}
                    disabled={isBuffering}
                    title={isBuffering ? "Buffering…" : isPlaying ? "Pause" : "Play"}
                    aria-label={isPlaying ? "Pause" : "Play"}
                    className="flex items-center justify-center h-11 w-11 rounded-full bg-[#F87B1B] hover:bg-[#E06A0F] disabled:opacity-60 disabled:cursor-wait text-white transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white shrink-0"
                >
                    {isBuffering ? (
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
                            <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
                        </svg>
                    ) : isPlaying ? (
                        <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden>
                            <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                        </svg>
                    ) : (
                        <svg className="h-4 w-4 fill-current ml-0.5" viewBox="0 0 24 24" aria-hidden>
                            <path d="M8 5v14l11-7z" />
                        </svg>
                    )}
                </button>

                <span className="font-mono text-xs font-bold tabular-nums text-room-fg select-none">
                    {isBuffering ? "Buffering…" : formatTime(currentTime)}
                    {!isBuffering && <span className="text-room-muted"> / {formatTime(totalDuration)}</span>}
                </span>

                <div className="ml-auto flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onSpeedChange(SPEEDS[(SPEEDS.indexOf(playbackSpeed) + 1) % SPEEDS.length])}
                        title={`Playback speed ${playbackSpeed}x - click to change`}
                        aria-label={`Playback speed ${playbackSpeed}x, click to change`}
                        className="flex h-9 min-w-[3.25rem] items-center justify-center gap-1 rounded-full border border-room-line bg-room-bar px-3 text-xs font-bold tabular-nums text-room-fg transition-colors hover:bg-room-line outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                    >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                        </svg>
                        {playbackSpeed}x
                    </button>
                    {trailing}
                </div>
            </div>
        </div>
    );
}
