"use client";

import React, { useEffect } from "react";
import { IconTrophy, IconMedal, IconX } from "@tabler/icons-react";
import { shortId } from "@/lib/shortId";

const AUTOCLOSE_MS = 15000;

interface LeaderboardEntry {
    rank: number;
    studentId: string;
    name: string;
    isCorrect: boolean;
    timeTakenMs: number;
}

interface PollLeaderboardModalProps {
    opened: boolean;
    onClose: () => void;
    questionText: string;
    top10: LeaderboardEntry[];
    totalSubmissions: number;
}

const PODIUM_COLORS = ["#F5B301", "#B0B7C3", "#C97B44"]; // gold, silver, bronze
const PODIUM_HEIGHTS = [72, 52, 36];

function formatTime(ms: number) {
    return `${(ms / 1000).toFixed(2)}s`;
}

// Admin is a silent observer — shared top10 only, no personal rank chip
// (there's no "admin's own submission" to show).
export default function PollLeaderboardModal({
    opened,
    onClose,
    questionText,
    top10,
    totalSubmissions,
}: PollLeaderboardModalProps) {
    useEffect(() => {
        if (!opened) return;
        const id = setTimeout(onClose, AUTOCLOSE_MS);
        return () => clearTimeout(id);
    }, [opened, onClose]);

    if (!opened) return null;

    const podium = [top10[1], top10[0], top10[2]];
    const rest = top10.slice(3);

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div
                className="rounded-3xl shadow-2xl max-w-md w-full border overflow-hidden max-h-[85vh] flex flex-col"
                style={{ background: "var(--surface-card)", borderColor: "var(--border)" }}
            >
                <div className="flex items-start justify-between p-5 pb-3">
                    <div className="flex items-center gap-2">
                        <IconTrophy size={22} className="text-amber-500" />
                        <h3 className="font-bold text-base" style={{ color: "var(--text-primary)" }}>
                            Poll Results
                        </h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-full flex items-center justify-center transition-colors"
                        style={{ background: "var(--surface-hover)" }}
                    >
                        <IconX size={16} style={{ color: "var(--text-muted)" }} />
                    </button>
                </div>
                <p className="px-5 pb-3 text-sm line-clamp-2" style={{ color: "var(--text-muted)" }}>
                    {questionText}
                </p>

                <div className="flex-1 overflow-y-auto px-5">
                    {top10.length === 0 ? (
                        <div className="text-center py-8 text-sm" style={{ color: "var(--text-muted)" }}>
                            No one submitted an answer.
                        </div>
                    ) : (
                        <>
                            <div className="flex items-end justify-center gap-2 mb-5">
                                {podium.map((entry, i) =>
                                    entry ? (
                                        <div key={entry.studentId} className="flex flex-col items-center gap-1.5 flex-1 max-w-[100px]">
                                            <div className="flex items-center gap-1">
                                                <IconMedal size={16} style={{ color: PODIUM_COLORS[i] }} />
                                                <span className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                                                    {entry.name} <span className="font-mono font-normal opacity-60">[{shortId(entry.studentId)}]</span>
                                                </span>
                                            </div>
                                            <div
                                                className="w-full rounded-t-xl flex items-start justify-center pt-1.5 shadow-sm"
                                                style={{
                                                    height: PODIUM_HEIGHTS[i],
                                                    background: `linear-gradient(180deg, ${PODIUM_COLORS[i]}, ${PODIUM_COLORS[i]}cc)`,
                                                }}
                                            >
                                                <span className="text-white font-bold text-lg">{entry.rank}</span>
                                            </div>
                                            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                                                {formatTime(entry.timeTakenMs)}
                                            </span>
                                        </div>
                                    ) : (
                                        <div key={i} className="flex-1 max-w-[100px]" />
                                    ),
                                )}
                            </div>

                            <div className="flex flex-col gap-1.5 pb-3">
                                {rest.map((entry) => (
                                    <div
                                        key={entry.studentId}
                                        className="flex items-center justify-between px-3 py-2 rounded-xl"
                                        style={{ background: "var(--surface-hover)" }}
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="text-xs font-bold w-5" style={{ color: "var(--text-muted)" }}>
                                                #{entry.rank}
                                            </span>
                                            <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                                                {entry.name} <span className="font-mono text-xs opacity-60">[{shortId(entry.studentId)}]</span>
                                            </span>
                                        </div>
                                        <span className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                                            {formatTime(entry.timeTakenMs)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                <div className="px-5 py-3 border-t flex items-center justify-between" style={{ borderColor: "var(--border)" }}>
                    <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {totalSubmissions} submission{totalSubmissions === 1 ? "" : "s"}
                    </span>
                </div>
            </div>
        </div>
    );
}
