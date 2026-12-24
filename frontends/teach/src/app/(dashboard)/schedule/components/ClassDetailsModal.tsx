"use client";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { classPlace, fmtDateTime } from "@/lib/format";
import type { ClassItem } from "@/modules/teacher/TeacherContext";

/** What opens when a class is chosen in the calendar. */
export function ClassDetailsModal({ cls, status, onClose, onJoin, onAgenda, onHomework, onReport }: {
    cls: ClassItem; status: string; onClose: () => void; onJoin: () => void; onAgenda?: () => void; onHomework: () => void; onReport: () => void;
}) {
    const place = classPlace(cls), done = status === "COMPLETED";
    const id = cls.classId || cls.id;
    return (
        <Modal opened onClose={onClose} title={cls.title} size="sm">
            <div className="space-y-4">
                <dl className="grid grid-cols-[5rem_1fr] gap-y-2 text-sm">
                    <dt className="text-[var(--text-muted)]">When</dt><dd className="font-medium">{fmtDateTime(cls.scheduledFor)}, {cls.duration} min</dd>
                    {cls.subject && <><dt className="text-[var(--text-muted)]">Subject</dt><dd className="font-medium">{cls.subject}</dd></>}
                    <dt className="text-[var(--text-muted)]">Where</dt><dd className="font-medium">{place ?? "Online"}</dd>
                    <dt className="text-[var(--text-muted)]">Plan</dt><dd>{cls.agenda || "Nothing written yet."}</dd>
                </dl>
                <div className="flex flex-wrap gap-2">
                    {status === "CURRENT" && <Button onClick={onJoin}>{place ? "Take attendance" : "Join room"}</Button>}
                    {done && <Link href={`/attendance?class=${id}`} className="inline-flex items-center rounded-lg border border-[#11224E] px-4 py-2 text-sm font-semibold text-[#11224E] dark:border-slate-500 dark:text-white">Attendance</Link>}
                    {onAgenda && <Button variant="outline" onClick={onAgenda}>{done ? "Notes" : "Write plan"}</Button>}
                    <Button variant="outline" onClick={onHomework}>Homework</Button>
                    {done && <Button variant="outline" onClick={onReport}>Report</Button>}
                    {done && !place && <Link href={`/recordings/${id}`} className="inline-flex items-center rounded-lg border border-[#11224E] px-4 py-2 text-sm font-semibold text-[#11224E] dark:border-slate-500 dark:text-white">Recording</Link>}
                </div>
            </div>
        </Modal>
    );
}
