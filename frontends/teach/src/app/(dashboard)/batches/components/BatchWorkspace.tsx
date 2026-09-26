"use client";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import type { BatchLiveState } from "@/lib/batchLiveState";
import { liveTag, slotsByDay, WEEK_DAYS, type TeacherBatch } from "./batchUtils";

interface BatchWorkspaceProps {
    batch: TeacherBatch;
    live?: BatchLiveState;
    startingDm: string | null;
    onSelectStudent: (student: any) => void;
    onMessageStudent: (studentId: string) => void;
}

function Fact({ label, value }: { label: string; value: string }) {
    return (
        <div className="min-w-0">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-1 text-sm font-semibold text-[#11224E] dark:text-white truncate">{value}</dd>
        </div>
    );
}

/** Inline detail for the selected batch: facts row, a 7-day week strip, and
 * the roster as a table. */
export function BatchWorkspace({ batch, live, startingDm, onSelectStudent, onMessageStudent }: BatchWorkspaceProps) {
    const router = useRouter();
    const students = batch.students || [];
    const tag = liveTag(batch, live);
    const week = slotsByDay(batch.availability);
    const capacity = batch.maxStudents || null;

    return (
        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <header className="flex flex-wrap items-start justify-between gap-4 px-6 pt-6">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-[#11224E] dark:text-white">
                            {batch.grade} {batch.subject}
                        </h2>
                        {tag && (
                            <span className="rounded px-2 py-0.5 text-[11px] font-bold text-white" style={{ backgroundColor: tag.color }}>
                                {tag.label}
                            </span>
                        )}
                        {batch.isCompleted && <span className="rounded bg-slate-500 px-2 py-0.5 text-[11px] font-bold text-white">Completed</span>}
                    </div>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                        {batch.name}
                        {batch.sectionName ? ` · Section ${batch.sectionName}` : ""}
                    </p>
                    {batch.description && <p className="mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-300">{batch.description}</p>}
                </div>
                <Button size="sm" variant="outline" onClick={() => router.push(`/schedule?batchId=${batch.id}`)}>
                    View on schedule
                </Button>
            </header>

            <dl className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 border-y border-slate-200 dark:border-slate-800 px-6 py-4">
                <Fact label="Enrolled" value={capacity ? `${students.length} of ${capacity}` : String(students.length)} />
                <Fact label="Your rate" value={batch.teacherPaymentRate ? `₹${batch.teacherPaymentRate} per class` : "Default rate"} />
                <Fact label="Grade" value={batch.grade || "-"} />
            </dl>

            <section className="px-6 py-6" aria-label="Weekly schedule">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Weekly schedule</h3>
                {Object.keys(week).length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Flexible timing</p>
                ) : (
                    <div className="mt-3 overflow-x-auto"><div className="grid grid-cols-7 gap-1.5 sm:gap-2 min-w-[490px]">
                        {WEEK_DAYS.map((d) => {
                            const slots = week[d];
                            return (
                                <div
                                    key={d}
                                    className={`min-h-[76px] rounded-lg border px-1.5 sm:px-2 py-2 text-center ${
                                        slots ? "border-[#11224E] bg-[#11224E] text-white" : "border-slate-200 dark:border-slate-800 text-slate-400"
                                    }`}
                                >
                                    <p className="text-[11px] font-bold uppercase tracking-wide">{d}</p>
                                    {slots?.map((s, i) => (
                                        <p key={i} className="mt-1 text-[10px] sm:text-xs leading-tight tabular-nums text-white/85">
                                            {s.from}
                                            <br />
                                            {s.to}
                                        </p>
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                    </div>
                )}
            </section>

            <section className="border-t border-slate-200 dark:border-slate-800" aria-label="Roster">
                <h3 className="px-6 pt-5 pb-3 text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Roster ({students.length})
                </h3>
                {students.length === 0 ? (
                    <p className="px-6 pb-6 text-sm text-slate-500">No students enrolled yet.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-y border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                                    <th className="px-6 py-2 font-semibold">Student</th>
                                    <th className="px-3 py-2 font-semibold hidden sm:table-cell">Email</th>
                                    <th className="px-6 py-2 font-semibold text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {students.map((s) => (
                                    <tr key={s.id}>
                                        <td className="px-6 py-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <Avatar name={s.name || s.email || "?"} size={30} />
                                                <span className="font-medium text-slate-900 dark:text-white truncate">{s.name || "Unknown student"}</span>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 text-slate-500 hidden sm:table-cell truncate max-w-[240px]">{s.email}</td>
                                        <td className="px-6 py-3">
                                            <div className="flex items-center justify-end gap-2">
                                                <Button size="xs" variant="outline" onClick={() => onSelectStudent(s)}>
                                                    Profile
                                                </Button>
                                                <Button size="xs" loading={startingDm === s.id} onClick={() => onMessageStudent(s.id)}>
                                                    Message
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </article>
    );
}
