"use client";

import React, { useState } from "react";
import { Plus, Trash1 } from "@tailgrids/icons";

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
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

const LABEL = "text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const FIELD =
    "w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#F87B1B] dark:border-slate-600 dark:text-white";

export default function PollTeacherPanel({ openPoll, onCreate, onClose, error }: PollTeacherPanelProps) {
    const [questionText, setQuestionText] = useState("");
    const [questionType, setQuestionType] = useState<QuestionType>("OBJECTIVE");
    const [options, setOptions] = useState<string[]>(["", ""]);
    // Objective polls mark the answer by row (so editing an option's text never
    // orphans the answer); free-text polls carry a reference string.
    const [correctIndex, setCorrectIndex] = useState<number | null>(null);
    const [referenceAnswer, setReferenceAnswer] = useState("");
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
            <div className="flex flex-1 flex-col p-4">
                <div className="flex items-end justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
                    <div>
                        <p className={LABEL}>Poll in progress</p>
                        <p className="mt-1 text-sm text-slate-500">
                            {openPoll.questionType === "OBJECTIVE" ? "Multiple choice" : "Free text"}
                        </p>
                    </div>
                    <p className="text-4xl font-bold tabular-nums leading-none text-[#11224E] dark:text-white">
                        {remaining}
                        <span className="ml-0.5 text-base font-semibold text-slate-500">s</span>
                    </p>
                </div>
                <p className="mt-4 line-clamp-4 text-base font-medium text-slate-900 dark:text-white">{openPoll.questionText}</p>
                {openPoll.options && openPoll.options.length > 0 && (
                    <ol className="mt-3 divide-y divide-slate-100 border-y border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-700">
                        {openPoll.options.map((o, i) => (
                            <li key={i} className="flex gap-3 py-2 text-slate-600 dark:text-slate-300">
                                <span className="w-4 font-semibold text-room-muted">{OPTION_LETTERS[i]}</span>
                                <span className="min-w-0 break-words">{o}</span>
                            </li>
                        ))}
                    </ol>
                )}
                <div className="mt-auto pt-6">
                    <div className="h-1 w-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full bg-[#F87B1B] transition-all duration-200 ease-linear" style={{ width: `${pct}%` }} />
                    </div>
                    <button
                        onClick={() => onClose(openPoll.id)}
                        className="mt-4 w-full rounded-md border border-[#11224E] py-2.5 text-sm font-semibold text-[#11224E] transition-colors hover:bg-[#11224E] hover:text-white dark:border-slate-500 dark:text-slate-200"
                    >
                        End poll now
                    </button>
                </div>
            </div>
        );
    }

    const filledOptions = options.map((o) => o.trim());
    const correctAnswer =
        questionType === "OBJECTIVE"
            ? correctIndex !== null
                ? (filledOptions[correctIndex] ?? "")
                : ""
            : referenceAnswer.trim();
    const canSubmit =
        questionText.trim().length > 0 &&
        correctAnswer.length > 0 &&
        (questionType === "SUBJECTIVE" || filledOptions.filter(Boolean).length >= 2);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        onCreate({
            questionText: questionText.trim(),
            questionType,
            options: questionType === "OBJECTIVE" ? filledOptions.filter(Boolean) : undefined,
            correctAnswer,
            durationSeconds: duration,
        });
        setQuestionText("");
        setOptions(["", ""]);
        setCorrectIndex(null);
        setReferenceAnswer("");
    };

    const removeOption = (i: number) => {
        setOptions((prev) => prev.filter((_, idx) => idx !== i));
        setCorrectIndex((c) => (c === null ? null : c === i ? null : c > i ? c - 1 : c));
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-y-auto">
            <div role="tablist" aria-label="Poll type" className="flex shrink-0 border-b border-slate-200 dark:border-slate-700">
                {(["OBJECTIVE", "SUBJECTIVE"] as const).map((t) => (
                    <button
                        key={t}
                        type="button"
                        role="tab"
                        aria-selected={questionType === t}
                        onClick={() => setQuestionType(t)}
                        className={`-mb-px flex-1 border-b-2 py-2.5 text-sm font-semibold transition-colors ${
                            questionType === t
                                ? "border-[#F87B1B] text-[#11224E] dark:text-white"
                                : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        }`}
                    >
                        {t === "OBJECTIVE" ? "Multiple choice" : "Free text"}
                    </button>
                ))}
            </div>

            <div className="flex flex-1 flex-col gap-5 p-4">
                {error ? <p className="bg-red-600 px-3 py-2 text-xs font-medium text-white">{error}</p> : null}

                <label className="block">
                    <span className={LABEL}>Question</span>
                    <textarea
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        placeholder="What is the powerhouse of the cell?"
                        rows={2}
                        className={`${FIELD} resize-none`}
                    />
                </label>

                {questionType === "OBJECTIVE" ? (
                    <fieldset className="min-w-0">
                        <legend className={LABEL}>Options - select the correct one</legend>
                        <ol className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                            {options.map((opt, i) => (
                                <li key={i} className="flex items-center gap-2 py-1">
                                    <input
                                        type="radio"
                                        name="poll-correct"
                                        checked={correctIndex === i}
                                        onChange={() => setCorrectIndex(i)}
                                        disabled={!opt.trim()}
                                        aria-label={`Mark option ${OPTION_LETTERS[i]} as correct`}
                                        className="h-4 w-4 shrink-0 accent-[#F87B1B]"
                                    />
                                    <span className="w-4 shrink-0 text-sm font-semibold text-room-muted">{OPTION_LETTERS[i]}</span>
                                    <input
                                        value={opt}
                                        onChange={(e) => setOptions((prev) => prev.map((o, idx) => (idx === i ? e.target.value : o)))}
                                        placeholder={`Option ${i + 1}`}
                                        className="min-w-0 flex-1 border-0 bg-transparent py-1.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
                                    />
                                    {options.length > 2 ? (
                                        <button
                                            type="button"
                                            onClick={() => removeOption(i)}
                                            aria-label={`Remove option ${OPTION_LETTERS[i]}`}
                                            className="shrink-0 text-room-muted hover:text-red-600"
                                        >
                                            <Trash1 size={16} />
                                        </button>
                                    ) : null}
                                </li>
                            ))}
                        </ol>
                        {options.length < 6 ? (
                            <button
                                type="button"
                                onClick={() => setOptions((prev) => [...prev, ""])}
                                className="mt-2 flex items-center gap-1 text-xs font-semibold text-[#11224E] hover:text-[#F87B1B] dark:text-slate-200"
                            >
                                <Plus size={14} /> Add option
                            </button>
                        ) : null}
                    </fieldset>
                ) : (
                    <label className="block">
                        <span className={LABEL}>Reference answer</span>
                        <input
                            value={referenceAnswer}
                            onChange={(e) => setReferenceAnswer(e.target.value)}
                            placeholder="e.g. Mitochondria"
                            className={FIELD}
                        />
                    </label>
                )}

                <fieldset>
                    <legend className={LABEL}>Time limit</legend>
                    <div className="mt-2 grid grid-cols-4 divide-x divide-slate-300 overflow-hidden rounded-md border border-slate-300 dark:divide-slate-600 dark:border-slate-600">
                        {DEFAULT_DURATIONS.map((d) => (
                            <button
                                key={d}
                                type="button"
                                aria-pressed={duration === d}
                                onClick={() => setDuration(d)}
                                className={`py-2 text-sm font-semibold tabular-nums transition-colors ${
                                    duration === d
                                        ? "bg-[#11224E] text-white"
                                        : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                                }`}
                            >
                                {d}s
                            </button>
                        ))}
                    </div>
                </fieldset>
            </div>

            <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
                <span className="text-xs text-slate-500">
                    {questionType === "OBJECTIVE" ? `${filledOptions.filter(Boolean).length} options` : "Free text"} · {duration}s
                </span>
                <button
                    type="submit"
                    disabled={!canSubmit}
                    className="rounded-md bg-[#F87B1B] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#E06A0F] disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800"
                >
                    Launch poll
                </button>
            </div>
        </form>
    );
}
