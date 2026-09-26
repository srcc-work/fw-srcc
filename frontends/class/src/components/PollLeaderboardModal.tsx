"use client";

import React, { useEffect } from "react";
import { OverlaySheet } from "@/components/ui/OverlaySheet";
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
    // Pinned bottom chip - always visible even if the viewer is outside top10.
    ownRank?: { rank: number; name: string; isCorrect: boolean; timeTakenMs: number } | null;
}

function formatTime(ms: number) {
    return `${(ms / 1000).toFixed(2)}s`;
}

export default function PollLeaderboardModal({
    opened,
    onClose,
    questionText,
    top10,
    totalSubmissions,
    ownRank,
}: PollLeaderboardModalProps) {
    useEffect(() => {
        if (!opened) return;
        const id = setTimeout(onClose, AUTOCLOSE_MS);
        return () => clearTimeout(id);
    }, [opened, onClose]);

    if (!opened) return null;

    return (
        <OverlaySheet
            title="Poll results"
            subtitle={questionText}
            onClose={onClose}
            footer={
                <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                        {totalSubmissions} submission{totalSubmissions === 1 ? "" : "s"}
                    </span>
                    {ownRank ? (
                        <span className={`text-xs font-semibold ${ownRank.isCorrect ? "text-emerald-700" : "text-red-600"}`}>
                            Your rank: #{ownRank.rank} · {formatTime(ownRank.timeTakenMs)}
                        </span>
                    ) : null}
                </div>
            }
        >
            {top10.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No one submitted an answer.</p>
            ) : (
                <ol className="-mx-6 -mt-5 divide-y divide-slate-100 border-b border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {top10.map((entry) => (
                        <li key={entry.studentId} className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 px-6 py-3">
                            <span className={`text-lg font-bold tabular-nums ${entry.rank <= 3 ? "text-[#F87B1B]" : "text-slate-400"}`}>
                                {entry.rank}
                            </span>
                            <span className="min-w-0 truncate text-sm font-medium text-slate-900 dark:text-white">
                                {entry.name}
                                <span className="ml-1.5 font-mono text-xs font-normal text-room-muted">[{shortId(entry.studentId)}]</span>
                            </span>
                            <span className="text-xs tabular-nums text-slate-500">{formatTime(entry.timeTakenMs)}</span>
                        </li>
                    ))}
                </ol>
            )}
        </OverlaySheet>
    );
}
