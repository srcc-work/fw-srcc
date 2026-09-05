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
    // Omitted for the teacher's own view (they didn't submit) — shown as a
    // pinned chip at the bottom for students/parents even when outside top10.
    ownRank?: { rank: number; name: string; isCorrect: boolean; timeTakenMs: number } | null;
}

const PODIUM_COLORS = ["#F5B301", "#B0B7C3", "#C97B44"]; // gold, silver, bronze
const PODIUM_HEIGHTS = [72, 52, 36];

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

    const podium = [top10[1], top10[0], top10[2]]; // 2nd, 1st, 3rd for center-stage layout
    const rest = top10.slice(3);

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[85vh] flex flex-col">
                <div className="flex items-start justify-between p-5 pb-3">
                    <div className="flex items-center gap-2">
                        <IconTrophy size={22} className="text-amber-500" />
                        <h3 className="font-bold text-slate-900 dark:text-white text-base">
                            Poll Results
                        </h3>
                    </div>
                    <button
                        onClick={onClose}
                        className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        <IconX size={16} className="text-slate-500" />
                    </button>
                </div>
                <p className="px-5 pb-3 text-sm text-slate-500 dark:text-slate-400 line-clamp-2">
                    {questionText}
                </p>

                <div className="flex-1 overflow-y-auto px-5">
                    {top10.length === 0 ? (
                        <div className="text-center py-8 text-slate-400 text-sm">
                            No one submitted an answer.
                        </div>
                    ) : (
                        <>
                            <div className="flex items-end justify-center gap-2 mb-5">
                                {podium.map((entry, i) =>
                                    entry ? (
                                        <div
                                            key={entry.studentId}
                                            className="flex flex-col items-center gap-1.5 flex-1 max-w-[100px]"
                                        >
                                            <div className="flex items-center gap-1">
                                                <IconMedal
                                                    size={16}
                                                    style={{ color: PODIUM_COLORS[i] }}
                                                />
                                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                                                    {entry.name}
                                                </span>
                                                <span className="text-[9px] font-mono text-slate-400">
                                                    [{shortId(entry.studentId)}]
                                                </span>
                                            </div>
                                            <div
                                                className="w-full rounded-t-xl flex items-start justify-center pt-1.5 shadow-sm"
                                                style={{
                                                    height: PODIUM_HEIGHTS[i],
                                                    background: `linear-gradient(180deg, ${PODIUM_COLORS[i]}, ${PODIUM_COLORS[i]}cc)`,
                                                }}
                                            >
                                                <span className="text-white font-bold text-lg">
                                                    {entry.rank}
                                                </span>
                                            </div>
                                            <span className="text-[11px] text-slate-400 font-medium">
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
                                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="text-xs font-bold text-slate-400 w-5">
                                                #{entry.rank}
                                            </span>
                                            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                {entry.name}
                                            </span>
                                            <span className="text-[9px] font-mono text-slate-400">
                                                [{shortId(entry.studentId)}]
                                            </span>
                                        </div>
                                        <span className="text-xs text-slate-400 font-medium">
                                            {formatTime(entry.timeTakenMs)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>

                <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                        {totalSubmissions} submission
                        {totalSubmissions === 1 ? "" : "s"}
                    </span>
                    {ownRank ? (
                        <div
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold ${
                                ownRank.isCorrect
                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                                    : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400"
                            }`}
                        >
                            Your rank: #{ownRank.rank} · {formatTime(ownRank.timeTakenMs)}
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
