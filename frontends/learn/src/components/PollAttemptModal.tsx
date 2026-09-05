"use client";

import React, { useEffect, useState } from "react";
import { IconClock, IconX } from "@tabler/icons-react";

// Auto-close delays (ms) — this modal only closes itself on the server's
// POLL_CLOSED event; if that never arrives (poll never explicitly closed,
// dropped websocket message, etc.) it would otherwise stay open forever.
const AUTOCLOSE_AFTER_SUBMIT_MS = 6000;
const AUTOCLOSE_AFTER_TIMEUP_MS = 5000;

type QuestionType = "OBJECTIVE" | "SUBJECTIVE";

interface OpenPoll {
    id: string;
    questionText: string;
    questionType: QuestionType;
    options: string[] | null;
    durationSeconds: number;
    startedAt: number;
    closesAt: number;
}

interface PollAttemptModalProps {
    poll: OpenPoll | null;
    alreadySubmitted: boolean;
    onSubmit: (answer: string) => void;
    onClose: () => void;
    error: string | null;
    submitted: { isCorrect: boolean } | null;
}

// Depleting circular arc, green -> amber -> red as time runs low — the one
// piece of pure creative-freedom animation this feature calls for.
function CountdownRing({ pct, seconds }: { pct: number; seconds: number }) {
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - pct / 100);
    const color = pct > 50 ? "#22c55e" : pct > 20 ? "#f59e0b" : "#ef4444";

    return (
        <div className="relative w-24 h-24">
            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                <circle cx="48" cy="48" r={radius} fill="none" stroke="currentColor" strokeWidth="6" className="text-slate-100 dark:text-slate-800" />
                <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    style={{ transition: "stroke-dashoffset 0.2s linear, stroke 0.3s" }}
                />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-black" style={{ color }}>
                    {seconds}
                </span>
            </div>
        </div>
    );
}

export default function PollAttemptModal({ poll, alreadySubmitted, onSubmit, onClose, error, submitted }: PollAttemptModalProps) {
    const [selected, setSelected] = useState<string | null>(null);
    const [freeText, setFreeText] = useState("");
    const [now, setNow] = useState(Date.now());
    const [hasSubmitted, setHasSubmitted] = useState(alreadySubmitted);

    useEffect(() => {
        setHasSubmitted(alreadySubmitted);
    }, [poll?.id, alreadySubmitted]);

    useEffect(() => {
        if (!poll) return;
        const id = setInterval(() => setNow(Date.now()), 200);
        return () => clearInterval(id);
    }, [poll?.id]);

    useEffect(() => {
        setSelected(null);
        setFreeText("");
    }, [poll?.id]);

    // Server normally closes this via POLL_CLOSED; auto-dismiss as a fallback
    // once the student has either answered or run out of time, so the modal
    // can never sit open forever waiting on a message that never arrives.
    // onClose is deliberately excluded from the deps below (same as the
    // timeUp effect further down) — StudentClassroom re-creates it as a new
    // inline function on every render (LiveKit's own hooks re-render very
    // often), and including it here meant this timer got cleared and
    // restarted on nearly every tick, so it could go minutes without ever
    // actually firing — the modal just never auto-closed after submitting.
    useEffect(() => {
        if (!poll) return;
        if (hasSubmitted) {
            const id = setTimeout(onClose, AUTOCLOSE_AFTER_SUBMIT_MS);
            return () => clearTimeout(id);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [poll?.id, hasSubmitted]);

    const timeUpNow = !!poll && !hasSubmitted && now >= poll.closesAt;
    useEffect(() => {
        if (!timeUpNow) return;
        const id = setTimeout(onClose, AUTOCLOSE_AFTER_TIMEUP_MS);
        return () => clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [poll?.id, timeUpNow]);

    if (!poll) return null;

    const remainingMs = Math.max(0, poll.closesAt - now);
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / (poll.durationSeconds * 1000)) * 100));
    const timeUp = remainingMs <= 0;

    const answer = poll.questionType === "OBJECTIVE" ? selected : freeText.trim();
    const canSubmit = !!answer && !timeUp && !hasSubmitted;

    const handleSubmit = () => {
        if (!canSubmit || !answer) return;
        setHasSubmitted(true);
        onSubmit(answer);
    };

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 p-6 flex flex-col items-center gap-5">
                <button
                    onClick={onClose}
                    aria-label="Close"
                    className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                    <IconX size={16} className="text-slate-500" />
                </button>
                <CountdownRing pct={pct} seconds={remainingSec} />

                <p className="text-center font-bold text-slate-900 dark:text-white text-lg leading-snug">
                    {poll.questionText}
                </p>

                {error ? (
                    <div className="w-full px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-xs font-medium text-center">
                        {error}
                    </div>
                ) : null}

                {hasSubmitted ? (
                    <div className="w-full py-4 text-center">
                        {submitted ? (
                            <div
                                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-bold text-sm ${
                                    submitted.isCorrect
                                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400"
                                        : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-400"
                                }`}
                            >
                                {submitted.isCorrect ? "Correct! 🎉" : "Answer submitted"}
                            </div>
                        ) : (
                            <p className="text-slate-400 text-sm font-medium">Waiting for results…</p>
                        )}
                    </div>
                ) : timeUp ? (
                    <div className="w-full py-4 text-center flex items-center justify-center gap-2 text-slate-400 text-sm font-semibold">
                        <IconClock size={16} /> Time's up
                    </div>
                ) : (
                    <>
                        {poll.questionType === "OBJECTIVE" ? (
                            <div className="w-full flex flex-col gap-2">
                                {(poll.options || []).map((opt) => (
                                    <button
                                        key={opt}
                                        onClick={() => setSelected(opt)}
                                        className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-semibold transition-colors ${
                                            selected === opt
                                                ? "border-sky-500 bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300"
                                                : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-300"
                                        }`}
                                    >
                                        {opt}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <input
                                value={freeText}
                                onChange={(e) => setFreeText(e.target.value)}
                                placeholder="Type your answer…"
                                autoFocus
                                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500"
                            />
                        )}

                        <button
                            onClick={handleSubmit}
                            disabled={!canSubmit}
                            className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:dark:bg-slate-800 disabled:text-slate-400 text-white font-bold text-sm transition-colors"
                        >
                            Submit Answer
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
