"use client";
import { OpenBook as Book, DoubleCheckMark, Fire, Pencil1 } from "@tailgrids/icons";
import { StatGrid, StatTile } from "@/components/ui/StatTile";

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

/** The student's four figures. */
export function ProgressRibbon({ streak, weekDots, attendancePct, attendanceSessions, pendingExercises, nextExerciseTitle, activeSubjects }: ProgressRibbonProps) {
    return (
        <StatGrid>
            <StatTile label="Class streak" value={`${streak} day${streak === 1 ? "" : "s"}`} icon={<Fire />}>
                <span className="flex gap-1" role="img" aria-label={`Classes attended on ${weekDots.filter((d) => d.done).length} days this week`}>
                    {weekDots.map((d, i) => <span key={i} title={d.label} className={`h-1.5 flex-1 rounded-full ${d.done ? "bg-[#F87B1B]" : d.isFuture ? "bg-slate-100 dark:bg-slate-800" : "bg-slate-300 dark:bg-slate-600"}`} />)}
                </span>
            </StatTile>
            <StatTile label="Attendance" value={attendancePct === null ? "No data yet" : `${attendancePct}%`} hint={attendancePct === null ? "Counted after your first class" : `Over ${attendanceSessions} classes`} icon={<DoubleCheckMark />} href="/performance" />
            <StatTile label="Tests to take" value={pendingExercises} hint={pendingExercises > 0 ? `Next: ${nextExerciseTitle || "Untitled"}` : "All caught up"} icon={<Pencil1 />} href="/exercises" />
            <StatTile label="Subjects" value={activeSubjects.length} hint={activeSubjects.slice(0, 3).join(", ") || "None yet"} icon={<Book />} href="/batches" />
        </StatGrid>
    );
}
