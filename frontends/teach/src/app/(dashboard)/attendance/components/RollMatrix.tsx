"use client";
import { Avatar } from "@/components/ui/Avatar";

export type RollStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";

export const ROLL_COLUMNS: { status: RollStatus; label: string; fill: string }[] = [
    { status: "PRESENT", label: "Present", fill: "bg-emerald-600 border-emerald-600" },
    { status: "LATE", label: "Late", fill: "bg-amber-500 border-amber-500" },
    { status: "EXCUSED", label: "Excused", fill: "bg-[#11224E] border-[#11224E]" },
    { status: "ABSENT", label: "Absent", fill: "bg-red-600 border-red-600" },
];

interface RollMatrixProps {
    students: { id: string; fullName: string }[];
    draft: Record<string, RollStatus>;
    onMark: (studentId: string, status: RollStatus) => void;
}

/** Roll sheet as a matrix: one row per student, one radio cell per status.
 * Scanning a column shows who is in each state at a glance. */
export function RollMatrix({ students, draft, onMark }: RollMatrixProps) {
    return (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                        <th className="px-3 py-3 text-left font-semibold sm:px-5">Student</th>
                        {ROLL_COLUMNS.map((c) => (
                            <th key={c.status} scope="col" className="w-11 px-1 py-3 text-center font-semibold sm:w-[76px] sm:px-2" title={c.label}>
                                <span className="sm:hidden">{c.label[0]}</span>
                                <span className="hidden sm:inline">{c.label}</span>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {students.map((s) => (
                        <tr key={s.id}>
                            <td className="px-3 py-2.5 sm:px-5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <Avatar name={s.fullName} size={30} />
                                    <span className="font-medium text-slate-900 dark:text-white sm:truncate">{s.fullName}</span>
                                </div>
                            </td>
                            {ROLL_COLUMNS.map((c) => {
                                const on = draft[s.id] === c.status;
                                return (
                                    <td key={c.status} className="px-1 py-2.5 text-center sm:px-2">
                                        <button
                                            type="button"
                                            role="radio"
                                            aria-checked={on}
                                            aria-label={`${s.fullName}: ${c.label}`}
                                            onClick={() => onMark(s.id, c.status)}
                                            className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                                                on ? c.fill : "border-slate-300 dark:border-slate-600 hover:border-slate-400"
                                            }`}
                                        >
                                            {on && <span className="h-2 w-2 rounded-full bg-white" />}
                                        </button>
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
