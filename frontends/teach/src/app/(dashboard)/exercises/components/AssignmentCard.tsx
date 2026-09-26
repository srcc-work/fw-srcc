import React from "react";

interface AssignmentCardProps {
    homework: {
        id: string;
        title: string;
        classTitle: string;
        dueAt: string;
        isPastDue: boolean;
        submissionCount: number;
        gradedCount: number;
    };
    onOpen: (id: string) => void;
}

/** Grading-queue row: title and class, due date, and a graded/total
 * progress bar. The row opens the grading sheet. */
export function AssignmentCard({ homework, onOpen }: AssignmentCardProps) {
    const pending = homework.submissionCount - homework.gradedCount;
    const label = homework.submissionCount === 0 ? "No submissions yet" : pending > 0 ? `${pending} to grade` : "All graded";
    const pillBg = homework.submissionCount === 0 ? "bg-slate-500" : pending > 0 ? "bg-amber-500" : "bg-emerald-600";
    const pct = homework.submissionCount > 0 ? Math.round((homework.gradedCount / homework.submissionCount) * 100) : 0;

    return (
        <li>
            <button
                type="button"
                onClick={() => onOpen(homework.id)}
                className="w-full flex flex-wrap items-center gap-x-6 gap-y-3 px-4 sm:px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
                <span className="min-w-0 flex-1 basis-56">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{homework.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {homework.classTitle} · {homework.isPastDue ? "was due" : "due"}{" "}
                        {new Date(homework.dueAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    </span>
                </span>
                <span className="w-full sm:w-52 shrink-0">
                    <span className="flex items-baseline justify-between text-xs text-slate-500">
                        <span>
                            {homework.gradedCount} of {homework.submissionCount} graded
                        </span>
                        <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">{pct}%</span>
                    </span>
                    <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <span className="block h-full rounded-full bg-[#11224E] dark:bg-slate-300" style={{ width: `${pct}%` }} />
                    </span>
                </span>
                <span className={`ml-auto shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${pillBg}`}>{label}</span>
            </button>
        </li>
    );
}
