"use client";

import React, { useEffect, useState } from "react";
import { ClockThree } from "@tailgrids/icons";
import { OverlaySheet } from "@/components/ui/OverlaySheet";

// Auto-close delays (ms) - this modal only closes itself on the server's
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
    // timeUp effect further down) - StudentClassroom re-creates it as a new
    // inline function on every render (LiveKit's own hooks re-render very
    // often), and including it here meant this timer got cleared and
    // restarted on nearly every tick, so it could go minutes without ever
    // actually firing - the modal just never auto-closed after submitting.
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

    const barColor = pct > 50 ? "var(--color-room-fg)" : pct > 20 ? "#CA8A04" : "#DC2626";

    return (
        <OverlaySheet
            title="Live poll"
            subtitle={poll.questionText}
            onClose={onClose}
            footer={
                !hasSubmitted && !timeUp ? (
                    <button
                        onClick={handleSubmit}
                        disabled={!canSubmit}
                        className="w-full rounded-lg bg-[#F87B1B] py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E06A0F] disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800"
                    >
                        Submit answer
                    </button>
                ) : undefined
            }
        >
            <div className="flex items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Time left</p>
                    <p className="text-5xl font-bold tabular-nums" style={{ color: barColor }}>
                        {remainingSec}
                        <span className="ml-1 text-lg font-semibold text-room-muted">s</span>
                    </p>
                </div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: barColor, transition: "width 0.2s linear" }} />
            </div>

            {error ? <p className="mt-5 border-y border-red-200 py-2.5 text-sm font-medium text-red-600">{error}</p> : null}

            <div className="mt-6">
                {hasSubmitted ? (
                    submitted ? (
                        <p className={`text-base font-semibold ${submitted.isCorrect ? "text-emerald-700" : "text-[#11224E] dark:text-white"}`}>
                            {submitted.isCorrect ? "Correct" : "Answer submitted"}
                        </p>
                    ) : (
                        <p className="text-sm font-medium text-slate-500">Waiting for results...</p>
                    )
                ) : timeUp ? (
                    <p className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                        <ClockThree size={16} /> Time is up
                    </p>
                ) : poll.questionType === "OBJECTIVE" ? (
                    <ul role="radiogroup" className="divide-y divide-slate-100 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {(poll.options || []).map((opt, i) => {
                            const on = selected === opt;
                            return (
                                <li key={opt}>
                                    <button
                                        type="button"
                                        role="radio"
                                        aria-checked={on}
                                        onClick={() => setSelected(opt)}
                                        className={`grid w-full grid-cols-[1.75rem_1fr] items-center gap-3 px-1 py-3.5 text-left text-sm transition-colors ${
                                            on ? "font-semibold text-[#11224E] dark:text-white" : "text-slate-700 hover:text-[#11224E] dark:text-slate-200"
                                        }`}
                                    >
                                        <span
                                            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                                                on ? "bg-[#11224E] text-white" : "border border-slate-300 text-slate-500 dark:border-slate-600"
                                            }`}
                                        >
                                            {String.fromCharCode(65 + i)}
                                        </span>
                                        {opt}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <input
                        value={freeText}
                        onChange={(e) => setFreeText(e.target.value)}
                        placeholder="Type your answer..."
                        autoFocus
                        className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#11224E] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                )}
            </div>
        </OverlaySheet>
    );
}
