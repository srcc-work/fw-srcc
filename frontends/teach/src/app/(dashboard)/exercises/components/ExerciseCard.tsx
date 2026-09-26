import React from "react";
import { Trash1 } from "@tailgrids/icons";

interface ExerciseCardProps {
    exam: any;
    batchStudentCount?: number;
    onNavigate: (path: string) => void;
    onDelete: (id: string) => void;
}

function Pill({ tone, children }: { tone: "emerald" | "amber" | "slate"; children: React.ReactNode }) {
    const bg = tone === "emerald" ? "bg-emerald-600" : tone === "amber" ? "bg-amber-500" : "bg-slate-500";
    return <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${bg}`}>{children}</span>;
}

/** Register row for one test: title and meta on the left, a submission
 * completion bar in the middle, status pills and delete on the right. */
export function ExerciseCard({ exam, batchStudentCount, onNavigate, onDelete }: ExerciseCardProps) {
    const isPublished = exam.status === "PUBLISHED";
    const now = Date.now();
    const startsAt = exam.startTime ? new Date(exam.startTime).getTime() : null;
    const endsAt = exam.endTime ? new Date(exam.endTime).getTime() : null;
    const scheduleState: "SCHEDULED" | "CLOSED" | null =
        startsAt && startsAt > now ? "SCHEDULED" : endsAt && endsAt < now ? "CLOSED" : null;

    const submissions = exam.submissionCount || 0;
    const completionRate = batchStudentCount ? Math.min(100, Math.round((submissions / batchStudentCount) * 100)) : null;
    const barWidth = completionRate ?? (submissions > 0 ? 100 : 0);
    const barTone = submissions === 0 ? "bg-slate-300" : barWidth >= 70 ? "bg-emerald-600" : barWidth >= 35 ? "bg-amber-500" : "bg-red-600";
    const avg =
        submissions > 0 && typeof exam.averageScore === "number" && exam.maxScore > 0
            ? ` · avg ${Math.round((exam.averageScore / exam.maxScore) * 100)}%`
            : "";

    return (
        <li id={`exam-${exam.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 sm:px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
            <button type="button" onClick={() => onNavigate(`exercises/${exam.id}`)} className="min-w-0 flex-1 basis-56 text-left">
                <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{exam.title}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {exam.courseTitle || "Unassigned"} · {exam.questionCount || 0} questions ·{" "}
                    {exam.durationMinutes ? `${exam.durationMinutes} min` : "Untimed"}
                </span>
            </button>

            <div className="w-full sm:w-52 shrink-0">
                <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-500">
                        {submissions === 0 ? "Not started" : `${submissions} submitted${avg}`}
                    </span>
                    {completionRate !== null && submissions > 0 && <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">{completionRate}%</span>}
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className={`h-full rounded-full ${barTone}`} style={{ width: `${barWidth}%` }} />
                </div>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0 ml-auto sm:w-56">
                <Pill tone={isPublished ? "emerald" : "amber"}>{exam.status}</Pill>
                {scheduleState && <Pill tone={scheduleState === "SCHEDULED" ? "amber" : "slate"}>{scheduleState === "SCHEDULED" ? "Scheduled" : "Closed"}</Pill>}
                <button
                    type="button"
                    onClick={() => onDelete(exam.id)}
                    aria-label={`Delete ${exam.title}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600"
                >
                    <Trash1 size={15} />
                </button>
            </div>
        </li>
    );
}
