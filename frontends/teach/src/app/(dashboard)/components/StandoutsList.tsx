"use client";
import { Avatar } from "@/components/ui/Avatar";
import type { StudentItem } from "@/modules/teacher/TeacherContext";

/** Ranked list with a thin score bar - reads as a leaderboard, not a stack
 * of bordered rows. */
export function StandoutsList({ students }: { students: StudentItem[] }) {
    if (students.length === 0) {
        return <p className="text-sm text-slate-500 dark:text-slate-400">No students enrolled yet.</p>;
    }
    const ranked = [...students].sort((a, b) => (Number(b.avgScore) || 0) - (Number(a.avgScore) || 0)).slice(0, 5);
    return (
        <ol className="space-y-4">
            {ranked.map((s, i) => {
                const score = Math.max(0, Math.min(100, Number(s.avgScore) || 0));
                return (
                    <li key={s.id} className="flex items-center gap-3">
                        <span className="w-4 shrink-0 text-xs font-bold tabular-nums text-slate-400">{i + 1}</span>
                        <Avatar name={s.name || "S"} size={30} />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{s.name}</p>
                                <p className="text-sm font-bold tabular-nums text-[#11224E] dark:text-white">{score}%</p>
                            </div>
                            <div className="mt-1.5 h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div className="h-full rounded-full bg-[#11224E] dark:bg-slate-300" style={{ width: `${score}%` }} />
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">{s.examsCompleted} tests completed</p>
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
