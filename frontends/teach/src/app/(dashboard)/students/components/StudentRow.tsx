"use client";
import { Envelope1, Phone } from "@tailgrids/icons";
import { Avatar } from "@/components/ui/Avatar";
import { shortId } from "@/lib/shortId";
import type { StudentItem } from "@/modules/teacher/TeacherContext";

/** One roster line: identity on the left, batch context in the middle,
 * score with a thin bar on the right. Whole row opens the profile sheet. */
export function StudentRow({ student, onOpen }: { student: StudentItem; onOpen: (id: string) => void }) {
    const batches = student.batches || [];
    const subjects = Array.from(new Set(batches.map((b) => b.subject).filter(Boolean)));
    const grades = Array.from(new Set(batches.map((b) => b.grade).filter(Boolean)));
    const score = Math.max(0, Math.min(100, Number(student.avgScore) || 0));

    return (
        <li className="flex items-center gap-4 px-4 sm:px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
            <button type="button" onClick={() => onOpen(student.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar name={student.name || "S"} size={36} />
                <span className="min-w-0">
                    <span className="flex items-baseline gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{student.name}</span>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">#{shortId(student.id)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {[grades.join(", "), subjects.join(", ")].filter(Boolean).join(" · ") || "No batch"}
                    </span>
                </span>
            </button>

            <div className="hidden sm:flex w-20 items-center justify-end gap-1 shrink-0">
                <a href={`mailto:${student.email}`} title={student.email} aria-label={`Email ${student.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#F87B1B]">
                    <Envelope1 size={16} />
                </a>
                {student.phone ? (
                    <a href={`tel:${student.phone}`} title={student.phone} aria-label={`Call ${student.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#F87B1B]">
                        <Phone size={16} />
                    </a>
                ) : (
                    <span className="w-8 shrink-0" aria-hidden />
                )}
            </div>

            <div className="w-24 sm:w-32 shrink-0">
                <p className="text-right text-sm font-bold tabular-nums text-[#11224E] dark:text-white">{score}%</p>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-[#11224E] dark:bg-slate-300" style={{ width: `${score}%` }} />
                </div>
                <p className="mt-1 text-right text-[11px] text-slate-500">{student.examsCompleted || 0} tests</p>
            </div>
        </li>
    );
}
