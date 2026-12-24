"use client";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { classPlace, fmtDateTime } from "@/lib/format";
import type { ClassItem } from "@/modules/student/StudentContext";

/** What opens when a class is chosen in the calendar. */
export function ClassDetailsModal({ cls, status, onClose, onJoin, onNotes, onHomework, onAttendance }: {
    cls: ClassItem; status: string; onClose: () => void; onJoin: () => void; onNotes: () => void; onHomework: () => void; onAttendance: () => void;
}) {
    const place = classPlace(cls), done = status === "COMPLETED";
    return (
        <Modal opened onClose={onClose} title={cls.title} size="sm">
            <div className="space-y-4">
                <dl className="grid grid-cols-[5rem_1fr] gap-y-2 text-sm">
                    <dt className="text-[var(--text-muted)]">When</dt><dd className="font-medium">{fmtDateTime(cls.scheduledFor)}, {cls.duration} min</dd>
                    {cls.teacherName && <><dt className="text-[var(--text-muted)]">Teacher</dt><dd className="font-medium">{cls.teacherName}</dd></>}
                    <dt className="text-[var(--text-muted)]">Where</dt><dd className="font-medium">{place ?? "Online"}</dd>
                    {cls.agenda && <><dt className="text-[var(--text-muted)]">Topic</dt><dd>{cls.agenda}</dd></>}
                </dl>
                <div className="flex flex-wrap gap-2">
                    {status === "CURRENT" && !place && <Button onClick={onJoin}>Join room</Button>}
                    <Button variant="outline" onClick={onNotes}>Notes</Button>
                    <Button variant="outline" onClick={onHomework}>Homework</Button>
                    {done && <Button variant="outline" onClick={onAttendance}>Attendance</Button>}
                    {done && !place && <Link href={`/recordings/${cls.classId || cls.id}`} className="inline-flex items-center rounded-lg border border-[#11224E] px-4 py-2 text-sm font-semibold text-[#11224E] dark:border-slate-500 dark:text-white">Recording</Link>}
                </div>
            </div>
        </Modal>
    );
}
