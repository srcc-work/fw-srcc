import { useState } from "react";
import { Button, Badge, SegmentedControl } from "@mantine/core";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { IconAlertTriangle, IconCircleCheck, IconCalendarCheck, IconStopwatch } from "@tabler/icons-react";

function formatDuration(ms: number): string {
    const mins = Math.round(ms / 60000);
    if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"}`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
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

    const timeTaken =
        submittedResult.submittedAt && submittedResult.startedAt
            ? formatDuration(submittedResult.submittedAt - submittedResult.startedAt)
            : null;

    return (
        <div className="flex-1 flex flex-col overflow-y-auto bg-slate-50 dark:bg-[#0B1121] p-6 md:p-12 min-h-screen">
            <div className="max-w-4xl w-full mx-auto">
                {/* Header Card */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 mb-8 shadow-sm flex flex-col md:flex-row items-center justify-between gap-8">
                    <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
                                {exam.title} Results
                            </h1>
                            <span className="px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400">
                                {submittedResult.status}
                            </span>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400 font-medium mb-1">
                            {exam.courseTitle}
                        </p>
                        <p className="text-sm text-slate-400 mb-4 whitespace-pre-wrap">
                            {exam.description || "No description provided."}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 mb-6">
                            {submittedResult.submittedAt && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
                                    <IconCalendarCheck size={14} />
                                    Submitted {new Date(submittedResult.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                </span>
                            )}
                            {timeTaken && (
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
                                    <IconStopwatch size={14} />
                                    Time Taken: {timeTaken}
                                </span>
                            )}
                        </div>

                        <div className="flex items-center gap-4">
                            <Button
                                onClick={onExit}
                                size="md"
                                radius="xl"
                                variant="light"
                            >
                                Return to Dashboard
                            </Button>
                        </div>
                    </div>

                    <div className="flex items-center gap-6 shrink-0 bg-slate-50 dark:bg-slate-800/50 p-6 rounded-2xl border border-slate-100 dark:border-slate-800">
                        <div className="text-center">
                            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-1">
                                Final Score
                            </p>
                            <p className="text-4xl font-black text-slate-800 dark:text-slate-100">
                                {Math.round(scorePercent)}%
                            </p>
                            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-1">
                                {correctCount}/{exam.questions.length} Correct
                            </p>
                            {submittedResult.strikes > 0 && (
                                <p className="text-xs text-rose-500 font-bold mt-2 uppercase">
                                    {submittedResult.strikes} Cheat Strikes
                                </p>
                            )}
                        </div>
                        <div className="w-40 h-40">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={[
                                            {
                                                name: "Correct",
                                                value: submittedResult.score,
                                            },
                                            {
                                                name: "Incorrect",
                                                value: Math.max(
                                                    0,
                                                    submittedResult.maxScore -
                                                        submittedResult.score,
                                                ),
                                            },
                                        ]}
                                        innerRadius={45}
                                        outerRadius={65}
                                        paddingAngle={5}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        <Cell key="cell-0" fill="#10b981" />
                                        <Cell key="cell-1" fill="#f43f5e" />
                                    </Pie>
                                    <Tooltip
                                        contentStyle={{
                                            borderRadius: "12px",
                                            border: "none",
                                            boxShadow:
                                                "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                                        }}
                                        itemStyle={{ fontWeight: "bold" }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                {/* Feedback */}
                {submittedResult.feedback && (
                    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-900/50 rounded-2xl p-6 mb-8 text-blue-800 dark:text-blue-300">
                        <h3 className="font-bold mb-2 flex items-center gap-2">
                            <IconAlertTriangle size={18} /> Teacher Feedback
                        </h3>
                        <p className="font-medium">
                            {submittedResult.feedback}
                        </p>
                    </div>
                )}

                {/* Detailed Review */}
                <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
                    <h2 className="text-xl font-black text-slate-800 dark:text-slate-200">
                        Detailed Review
                    </h2>
                    {exam.questions.length - correctCount > 0 && (
                        <SegmentedControl
                            value={reviewFilter}
                            onChange={(v) => setReviewFilter(v as any)}
                            data={[
                                { label: "All Questions", value: "all" },
                                { label: "Review Incorrect Answers", value: "incorrect" },
                            ]}
                            color="red"
                            size="sm"
                        />
                    )}
                </div>
                <div className="space-y-6 pb-20">
                    {exam.questions.map((q: any, idx: number) => {
                        const userAnswer = finalAnswers[q.qId] || "";
                        const isCorrect =
                            q.correctAnswer && userAnswer === q.correctAnswer;

                        if (reviewFilter === "incorrect" && isCorrect) return null;

                        return (
                            <div
                                key={q.qId}
                                className={`rounded-2xl border-2 p-6 transition-all ${isCorrect ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/30 dark:bg-emerald-900/10" : "border-red-200 bg-red-50/50 dark:border-red-900/30 dark:bg-red-900/10"}`}
                            >
                                <div className="flex items-start justify-between gap-4 mb-4">
                                    <h3 className="font-bold text-lg text-slate-800 dark:text-slate-200">
                                        <span className="text-slate-400 mr-2">
                                            {idx + 1}.
                                        </span>{" "}
                                        {q.text}
                                    </h3>
                                    {isCorrect ? (
                                        <Badge
                                            color="teal"
                                            size="lg"
                                            variant="light"
                                            className="shrink-0"
                                        >
                                            Correct
                                        </Badge>
                                    ) : (
                                        <Badge
                                            color="red"
                                            size="lg"
                                            variant="light"
                                            className="shrink-0"
                                        >
                                            Incorrect
                                        </Badge>
                                    )}
                                </div>

                                {q.imageUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={q.imageUrl}
                                        alt={`Question ${idx + 1} illustration`}
                                        className="max-h-64 w-auto max-w-full rounded-xl border border-slate-200 dark:border-slate-700 mb-4 object-contain"
                                    />
                                )}

                                {q.options.length === 0 ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                                        <div className="p-4 rounded-xl border-2 bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                Your Answer
                                            </p>
                                            <p className="text-sm text-slate-700 dark:text-slate-300">
                                                {userAnswer || "No answer submitted"}
                                            </p>
                                        </div>
                                        {q.correctAnswer ? (
                                            <div className="p-4 rounded-xl border-2 bg-emerald-50/50 dark:bg-emerald-900/10 border-emerald-500/30 dark:border-emerald-500/20">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                                                    Accepted Answer
                                                </p>
                                                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                                    {q.correctAnswer}
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="p-4 rounded-xl border-2 bg-amber-50/50 dark:bg-amber-900/10 border-amber-300/50 dark:border-amber-800/50">
                                                <p className="text-sm italic text-amber-600 dark:text-amber-400">
                                                    Graded manually by your teacher
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
                                    {q.options.map(
                                        (opt: string, oIdx: number) => {
                                            const isUserChoice =
                                                userAnswer === opt;
                                            const isActualCorrect =
                                                q.correctAnswer === opt;
                                            const letter = String.fromCharCode(
                                                65 + oIdx,
                                            );

                                            let bgClass =
                                                "bg-slate-50/50 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800/60";
                                            let textClass =
                                                "text-slate-700 dark:text-slate-300";
                                            let badgeClass =
                                                "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400";

                                            if (isActualCorrect) {
                                                bgClass =
                                                    "bg-emerald-50/50 dark:bg-emerald-900/10 border-emerald-500/30 dark:border-emerald-500/20 shadow-sm";
                                                textClass =
                                                    "text-emerald-700 dark:text-emerald-400 font-bold";
                                                badgeClass =
                                                    "bg-emerald-500 text-white shadow-sm shadow-emerald-200 dark:shadow-none";
                                            } else if (
                                                isUserChoice &&
                                                !isActualCorrect
                                            ) {
                                                bgClass =
                                                    "bg-rose-50/50 dark:bg-rose-900/10 border-rose-500/30 dark:border-rose-500/20 shadow-sm";
                                                textClass =
                                                    "text-rose-700 dark:text-rose-400 font-bold";
                                                badgeClass =
                                                    "bg-rose-500 text-white shadow-sm shadow-rose-200 dark:shadow-none";
                                            }

                                            return (
                                                <div
                                                    key={`q-${q.qId}-opt-${oIdx}`}
                                                    className={`p-4 rounded-xl border-2 flex items-center gap-4 transition-all ${bgClass}`}
                                                >
                                                    <div
                                                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black transition-colors ${badgeClass}`}
                                                    >
                                                        {letter}
                                                    </div>
                                                    <span
                                                        className={`text-sm flex-1 break-words ${textClass}`}
                                                    >
                                                        {opt}
                                                    </span>
                                                    {isActualCorrect && (
                                                        <IconCircleCheck
                                                            size={18}
                                                            className="text-emerald-500 drop-shadow-sm"
                                                        />
                                                    )}
                                                    {isUserChoice &&
                                                        !isActualCorrect && (
                                                            <IconAlertTriangle
                                                                size={18}
                                                                className="text-rose-500 drop-shadow-sm"
                                                            />
                                                        )}
                                                </div>
                                            );
                                        },
                                    )}
                                </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
