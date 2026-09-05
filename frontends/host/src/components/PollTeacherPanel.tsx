"use client";

import React, { useState } from "react";
import { IconPlus, IconTrash, IconClock, IconChartBar } from "@tabler/icons-react";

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

interface PollTeacherPanelProps {
    openPoll: OpenPoll | null;
    onCreate: (poll: {
        questionText: string;
        questionType: QuestionType;
        options?: string[];
        correctAnswer: string;
        durationSeconds: number;
    }) => void;
    onClose: (pollId: string) => void;
    error: string | null;
}

const DEFAULT_DURATIONS = [15, 30, 60, 90];

export default function PollTeacherPanel({ openPoll, onCreate, onClose, error }: PollTeacherPanelProps) {
    const [questionText, setQuestionText] = useState("");
    const [questionType, setQuestionType] = useState<QuestionType>("OBJECTIVE");
    const [options, setOptions] = useState<string[]>(["", ""]);
    const [correctAnswer, setCorrectAnswer] = useState("");
    const [duration, setDuration] = useState(30);
    const [now, setNow] = useState(Date.now());

    React.useEffect(() => {
        if (!openPoll) return;
        const id = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(id);
    }, [openPoll]);

    if (openPoll) {
        const remaining = Math.max(0, Math.ceil((openPoll.closesAt - now) / 1000));
        const pct = Math.max(0, Math.min(100, (remaining / openPoll.durationSeconds) * 100));
        return (
            <div className="flex-1 flex flex-col items-center justify-center gap-5 p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center">
                    <IconChartBar size={28} className="text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                    <p className="font-bold text-slate-900 dark:text-white mb-1">Poll is live</p>
                    <p className="text-sm text-slate-500 line-clamp-3 max-w-xs">{openPoll.questionText}</p>
                </div>
                <div className="w-full max-w-[220px] h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                        className="h-full bg-indigo-500 transition-all duration-200 ease-linear"
                        style={{ width: `${pct}%` }}
                    />
                </div>
                <div className="flex items-center gap-1.5 text-slate-500 text-sm font-semibold">
                    <IconClock size={15} /> {remaining}s remaining
                </div>
                <button
                    onClick={() => onClose(openPoll.id)}
                    className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                    End poll now
                </button>
            </div>
        );
    }

    const canSubmit =
        questionText.trim().length > 0 &&
        correctAnswer.trim().length > 0 &&
        (questionType === "SUBJECTIVE" || options.filter((o) => o.trim()).length >= 2);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        onCreate({
            questionText: questionText.trim(),
            questionType,
            options: questionType === "OBJECTIVE" ? options.map((o) => o.trim()).filter(Boolean) : undefined,
            correctAnswer: correctAnswer.trim(),
            durationSeconds: duration,
        });
        setQuestionText("");
        setOptions(["", ""]);
        setCorrectAnswer("");
    };

    return (
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            {error ? (
                <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 text-xs font-medium">
                    {error}
                </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">Question</label>
                <textarea
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="What's the powerhouse of the cell?"
                    rows={2}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
            </div>

            <div className="flex gap-2">
                {(["OBJECTIVE", "SUBJECTIVE"] as const).map((t) => (
                    <button
                        key={t}
                        type="button"
                        onClick={() => setQuestionType(t)}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors ${
                            questionType === t
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                        }`}
                    >
                        {t === "OBJECTIVE" ? "Multiple Choice" : "Free Text"}
                    </button>
                ))}
            </div>

            {questionType === "OBJECTIVE" ? (
                <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">Options</label>
                    {options.map((opt, i) => (
                        <div key={i} className="flex items-center gap-2">
                            <input
                                value={opt}
                                onChange={(e) =>
                                    setOptions((prev) => prev.map((o, idx) => (idx === i ? e.target.value : o)))
                                }
                                placeholder={`Option ${i + 1}`}
                                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                            {options.length > 2 ? (
                                <button
                                    type="button"
                                    onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}
                                    className="text-slate-400 hover:text-rose-500"
                                >
                                    <IconTrash size={16} />
                                </button>
                            ) : null}
                        </div>
                    ))}
                    {options.length < 6 ? (
                        <button
                            type="button"
                            onClick={() => setOptions((prev) => [...prev, ""])}
                            className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 mt-1"
                        >
                            <IconPlus size={14} /> Add option
                        </button>
                    ) : null}
                </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                    {questionType === "OBJECTIVE" ? "Correct option" : "Reference answer"}
                </label>
                {questionType === "OBJECTIVE" ? (
                    <select
                        value={correctAnswer}
                        onChange={(e) => setCorrectAnswer(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <option value="">Select the correct option</option>
                        {options.filter((o) => o.trim()).map((o, i) => (
                            <option key={i} value={o}>
                                {o}
                            </option>
                        ))}
                    </select>
                ) : (
                    <input
                        value={correctAnswer}
                        onChange={(e) => setCorrectAnswer(e.target.value)}
                        placeholder="e.g. Mitochondria"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                )}
            </div>

            <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">Duration</label>
                <div className="flex gap-2">
                    {DEFAULT_DURATIONS.map((d) => (
                        <button
                            key={d}
                            type="button"
                            onClick={() => setDuration(d)}
                            className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors ${
                                duration === d ? "bg-indigo-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                            }`}
                        >
                            {d}s
                        </button>
                    ))}
                </div>
            </div>

            <button
                type="submit"
                disabled={!canSubmit}
                className="mt-auto py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:dark:bg-slate-800 disabled:text-slate-400 text-white font-bold text-sm transition-colors"
            >
                Launch Poll
            </button>
        </form>
    );
}
