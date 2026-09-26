"use client";

export interface WeekDot {
    label: string;
    done: boolean;
    isFuture: boolean;
}

interface ProgressRibbonProps {
    streak: number;
    weekDots: WeekDot[];
    attendancePct: number | null;
    attendanceSessions: number;
    pendingExercises: number;
    nextExerciseTitle?: string;
    activeSubjects: string[];
}

function Segment({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex flex-col gap-1.5 px-5 py-4 min-w-0 bg-white dark:bg-slate-900">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {label}
            </span>
            {children}
        </div>
    );
}

/** One continuous strip of four readouts divided by hairlines - replaces a row
 * of separate stat cards. Values sit inline with their context, no icon tiles. */
export function ProgressRibbon({
    streak,
    weekDots,
    attendancePct,
    attendanceSessions,
    pendingExercises,
    nextExerciseTitle,
    activeSubjects,
}: ProgressRibbonProps) {
    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
            <Segment label="Streak">
                <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#11224E] dark:text-white leading-none">{streak}</span>
                    <span className="text-xs text-slate-500">day{streak === 1 ? "" : "s"}</span>
                </div>
                <div className="flex gap-1" aria-label="This week">
                    {weekDots.map((d, i) => (
                        <span
                            key={i}
                            title={d.label}
                            className={`h-1.5 flex-1 rounded-full ${
                                d.done
                                    ? "bg-[#F87B1B]"
                                    : d.isFuture
                                      ? "bg-slate-100 dark:bg-slate-800"
                                      : "bg-slate-300 dark:bg-slate-700"
                            }`}
                        />
                    ))}
                </div>
            </Segment>

            <Segment label="Attendance">
                <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#11224E] dark:text-white leading-none">
                        {attendancePct === null ? "-" : `${attendancePct}%`}
                    </span>
                    <span className="text-xs text-slate-500">
                        {attendancePct === null ? "no data yet" : `over ${attendanceSessions} sessions`}
                    </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                        className={`h-full rounded-full ${
                            attendancePct !== null && attendancePct >= 85 ? "bg-emerald-600" : "bg-amber-500"
                        }`}
                        style={{ width: `${attendancePct ?? 0}%` }}
                    />
                </div>
            </Segment>

            <Segment label="To practice">
                <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#11224E] dark:text-white leading-none">
                        {pendingExercises}
                    </span>
                    <span className="text-xs text-slate-500">pending</span>
                </div>
                <p className="text-xs text-slate-500 truncate" title={nextExerciseTitle}>
                    {pendingExercises > 0 ? `Next: ${nextExerciseTitle || "Untitled"}` : "All caught up"}
                </p>
            </Segment>

            <Segment label="Subjects">
                <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#11224E] dark:text-white leading-none">
                        {activeSubjects.length}
                    </span>
                    <span className="text-xs text-slate-500">active</span>
                </div>
                <p className="text-xs text-slate-500 truncate">{activeSubjects.slice(0, 3).join(" / ") || "None yet"}</p>
            </Segment>
        </div>
    );
}
