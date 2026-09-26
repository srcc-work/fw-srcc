import { useState } from "react";
import { SegmentedControl } from "@/components/ui/FormFields";
import { InfoTriangle, CheckCircle1 } from "@tailgrids/icons";

function formatDuration(ms: number): string {
    const mins = Math.round(ms / 60000);
    if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"}`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
}

/** Solid verdict marker - white text on a solid status color, never a tint. */
function Verdict({ ok }: { ok: boolean }) {
    return (
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-white ${ok ? "bg-emerald-600" : "bg-red-600"}`}>
            {ok ? <CheckCircle1 size={12} /> : <InfoTriangle size={12} />}
            {ok ? "Correct" : "Incorrect"}
        </span>
    );
}

function Ledger({ rows }: { rows: { label: string; value: React.ReactNode; danger?: boolean }[] }) {
    return (
        <dl className="grid grid-cols-2 divide-x divide-y divide-slate-200 border border-slate-200 dark:divide-slate-800 dark:border-slate-800 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            {rows.map((r) => (
                <div key={r.label} className="px-4 py-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{r.label}</dt>
                    <dd className={`mt-1 text-lg font-semibold tabular-nums ${r.danger ? "text-red-600" : "text-slate-900 dark:text-white"}`}>{r.value}</dd>
                </div>
            ))}
        </dl>
    );
}

export default function ExamResultViewer({
    submittedResult,
    exam,
    answers,
    onExit,
}: {
    submittedResult: any;
    exam: any;
    answers: Record<number, string>;
    onExit: () => void;
}) {
    const [reviewFilter, setReviewFilter] = useState<"all" | "incorrect">("all");

    const scorePercent =
        submittedResult.maxScore > 0
            ? (submittedResult.score / submittedResult.maxScore) * 100
            : 0;

    const finalAnswers = submittedResult.answers
        ? submittedResult.answers.reduce(
              (acc: any, curr: any) => ({ ...acc, [curr.qId]: curr.answer }),
              {},
          )
        : answers;

    const correctCount = exam.questions.filter(
        (q: any) => q.correctAnswer && (finalAnswers[q.qId] || "") === q.correctAnswer,
    ).length;
    const unansweredCount = exam.questions.filter((q: any) => !(finalAnswers[q.qId] || "")).length;
    const incorrectCount = exam.questions.filter((q: any) => !!q.correctAnswer && !!(finalAnswers[q.qId] || "") && finalAnswers[q.qId] !== q.correctAnswer).length;
    const notCorrectCount = exam.questions.length - correctCount;

    const timeTaken =
        submittedResult.submittedAt && submittedResult.startedAt
            ? formatDuration(submittedResult.submittedAt - submittedResult.startedAt)
            : null;

    const isCorrectQ = (q: any) => !!q.correctAnswer && (finalAnswers[q.qId] || "") === q.correctAnswer;

    return (
        <div className="flex min-h-screen flex-1 flex-col overflow-y-auto bg-white dark:bg-[#0B1121]">
            {/* Title strip */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800 md:px-10">
                <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#F87B1B]">
                        Result · {String(submittedResult.status || "").toLowerCase()}
                    </p>
                    <h1 className="truncate text-lg font-semibold text-[#11224E] dark:text-white">
                        {exam.title}
                        {exam.courseTitle ? <span className="ml-2 font-medium text-slate-400">{exam.courseTitle}</span> : null}
                    </h1>
                </div>
                <button
                    type="button"
                    onClick={onExit}
                    className="rounded-lg border border-[#11224E] px-4 py-2 text-sm font-semibold text-[#11224E] transition-colors hover:bg-[#11224E] hover:text-white dark:border-slate-600 dark:text-slate-200"
                >
                    Back to exercises
                </button>
            </header>

            <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-10">
                {/* Score + ledger */}
                <section className="grid gap-6 md:grid-cols-[220px_1fr] md:items-end">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Final score</p>
                        <p className="mt-1 text-6xl font-semibold tabular-nums text-[#11224E] dark:text-white">
                            {Math.round(scorePercent)}
                            <span className="text-3xl text-slate-400">%</span>
                        </p>
                        <p className="mt-1 text-sm text-slate-500 tabular-nums">
                            {submittedResult.score} / {submittedResult.maxScore} marks
                        </p>
                    </div>
                    <Ledger
                        rows={[
                            { label: "Correct", value: correctCount },
                            { label: "Incorrect", value: incorrectCount },
                            { label: "Unanswered", value: unansweredCount },
                            { label: "Time taken", value: timeTaken ?? "-" },
                            {
                                label: "Submitted",
                                value: submittedResult.submittedAt
                                    ? new Date(submittedResult.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                                    : "-",
                            },
                            { label: "Strikes", value: submittedResult.strikes || 0, danger: (submittedResult.strikes || 0) > 0 },
                        ]}
                    />
                </section>

                {submittedResult.feedback && (
                    <section className="mt-8 border-y border-slate-200 py-4 dark:border-slate-800">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Teacher feedback</p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-800 dark:text-slate-200">{submittedResult.feedback}</p>
                    </section>
                )}

                {/* Question map: jump to a question, verdict as solid cell */}
                <section className="mt-8">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Question map</h2>
                        {notCorrectCount > 0 && (
                            <SegmentedControl
                                value={reviewFilter}
                                onChange={(v) => setReviewFilter(v as any)}
                                data={[
                                    { label: "All questions", value: "all" },
                                    { label: "Not correct only", value: "incorrect" },
                                ]}
                            />
                        )}
                    </div>
                    <ol className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1.5">
                        {exam.questions.map((q: any, idx: number) => {
                            const ok = isCorrectQ(q);
                            const manual = !q.correctAnswer;
                            return (
                                <li key={q.qId}>
                                    <a
                                        href={`#q-${q.qId}`}
                                        aria-label={`Question ${idx + 1}: ${manual ? "graded manually" : ok ? "correct" : "incorrect"}`}
                                        className={`flex h-9 items-center justify-center rounded-lg text-sm font-semibold tabular-nums text-white ${
                                            manual ? "bg-slate-400" : ok ? "bg-emerald-600" : "bg-red-600"
                                        }`}
                                    >
                                        {idx + 1}
                                    </a>
                                </li>
                            );
                        })}
                    </ol>
                </section>

                {/* Per-question review ledger */}
                <ol className="mt-8 divide-y divide-slate-200 border-y border-slate-200 pb-0 dark:divide-slate-800 dark:border-slate-800">
                    {exam.questions.map((q: any, idx: number) => {
                        const userAnswer = finalAnswers[q.qId] || "";
                        const ok = isCorrectQ(q);
                        if (reviewFilter === "incorrect" && ok) return null;

                        return (
                            <li key={q.qId} id={`q-${q.qId}`} className="grid scroll-mt-4 gap-4 py-6 md:grid-cols-[3rem_1fr]">
                                <span className="text-2xl font-semibold tabular-nums text-slate-300 dark:text-slate-600">
                                    {String(idx + 1).padStart(2, "0")}
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-start justify-between gap-4">
                                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{q.text}</h3>
                                        {q.correctAnswer ? <Verdict ok={ok} /> : (
                                            <span className="shrink-0 rounded-md bg-slate-500 px-2 py-0.5 text-xs font-semibold text-white">Manual</span>
                                        )}
                                    </div>

                                    {q.imageUrl && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={q.imageUrl}
                                            alt={`Question ${idx + 1} illustration`}
                                            className="mt-3 max-h-64 w-auto max-w-full rounded-xl border border-slate-200 object-contain dark:border-slate-700"
                                        />
                                    )}

                                    {q.options.length === 0 ? (
                                        <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                                            <div>
                                                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Your answer</dt>
                                                <dd className="mt-0.5 whitespace-pre-wrap text-slate-800 dark:text-slate-200">{userAnswer || "No answer submitted"}</dd>
                                            </div>
                                            <div>
                                                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                                    {q.correctAnswer ? "Accepted answer" : "Grading"}
                                                </dt>
                                                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-200">
                                                    {q.correctAnswer || "Graded manually by your teacher"}
                                                </dd>
                                            </div>
                                        </dl>
                                    ) : (
                                        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/60">
                                            {q.options.map((opt: string, oIdx: number) => {
                                                const isUserChoice = userAnswer === opt;
                                                const isActualCorrect = q.correctAnswer === opt;
                                                return (
                                                    <li key={`q-${q.qId}-opt-${oIdx}`} className="grid grid-cols-[1.75rem_1fr_auto] items-center gap-3 py-2 text-sm">
                                                        <span
                                                            className={`flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold ${
                                                                isActualCorrect
                                                                    ? "bg-emerald-600 text-white"
                                                                    : isUserChoice
                                                                      ? "bg-red-600 text-white"
                                                                      : "border border-slate-300 text-slate-500 dark:border-slate-700"
                                                            }`}
                                                        >
                                                            {String.fromCharCode(65 + oIdx)}
                                                        </span>
                                                        <span className={`break-words ${isActualCorrect || isUserChoice ? "font-semibold text-slate-900 dark:text-white" : "text-slate-600 dark:text-slate-400"}`}>
                                                            {opt}
                                                        </span>
                                                        <span className="text-xs font-semibold text-slate-500">
                                                            {isActualCorrect && isUserChoice ? "Your answer · correct" : isActualCorrect ? "Correct answer" : isUserChoice ? "Your answer" : ""}
                                                        </span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            </div>
        </div>
    );
}
