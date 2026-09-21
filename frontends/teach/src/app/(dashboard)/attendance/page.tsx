"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { DoubleCheckMark, UserCircle1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { ATTENDANCE_STATUS_TONE } from "@/components/ui/Chip";
import { PageTransition } from "@/modules/teacher/components";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

type Status = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
const STATUSES: Status[] = ["PRESENT", "LATE", "EXCUSED", "ABSENT"];

const STATUS_STYLE: Record<Status, { active: string; label: string }> = {
    PRESENT: { active: "bg-emerald-600 text-white border-emerald-600", label: "Present" },
    LATE: { active: "bg-amber-500 text-white border-amber-500", label: "Late" },
    EXCUSED: { active: "bg-blue-600 text-white border-blue-600", label: "Excused" },
    ABSENT: { active: "bg-rose-600 text-white border-rose-600", label: "Absent" },
};

export default function AttendancePage() {
    const { classes, session } = useTeacher();
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const sortedClasses = useMemo(
        () => [...classes].sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime()),
        [classes],
    );
    const [classId, setClassId] = useState<string | null>(null);
    useEffect(() => {
        if (!classId && sortedClasses.length > 0) setClassId(sortedClasses[0].id);
    }, [sortedClasses, classId]);

    const { data, isLoading, mutate } = useSWR(
        classId && token ? [`/classes/${classId}/roll-call`, token] : null,
        swrFetcher,
    );

    const [draft, setDraft] = useState<Record<string, Status>>({});
    useEffect(() => {
        if (data?.students) {
            const next: Record<string, Status> = {};
            for (const s of data.students) if (s.status) next[s.id] = s.status;
            setDraft(next);
        }
    }, [data]);

    const [saving, setSaving] = useState(false);

    const students: { id: string; fullName: string; status: Status | null }[] = data?.students || [];
    const markedCount = Object.keys(draft).length;
    const presentCount = Object.values(draft).filter((s) => s === "PRESENT" || s === "LATE").length;
    const rate = markedCount > 0 ? Math.round((presentCount / markedCount) * 100) : 0;

    const handleSave = async () => {
        if (!classId || !token) return;
        const records = Object.entries(draft).map(([studentId, status]) => ({ studentId, status }));
        if (records.length === 0) {
            notifications.show({ title: "Nothing to save", message: "Mark at least one student first.", color: "gray" });
            return;
        }
        setSaving(true);
        try {
            const res = await apiFetch(`/classes/${classId}/roll-call`, token, {
                method: "POST",
                body: JSON.stringify({ records }),
            });
            if (!res.success) throw new Error(res.error || "Failed to save attendance");
            notifications.show({ title: "Saved", message: `Attendance recorded for ${records.length} student${records.length === 1 ? "" : "s"}.`, color: "teal" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <PageTransition>
            <PageShell
                title="Attendance"
                icon={<DoubleCheckMark size={20} />}
                actions={
                    <Select
                        placeholder="Select a class"
                        value={classId}
                        onChange={setClassId}
                        data={sortedClasses.map((c) => ({
                            value: c.id,
                            label: `${c.title} - ${new Date(c.scheduledFor).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
                        }))}
                        style={{ width: 280 }}
                    />
                }
            >
                <div className="flex-1 overflow-auto p-6 max-w-[1400px] mx-auto w-full">
                    {!classId ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center text-sm text-slate-500">
                            No classes yet - schedule one to take roll-call.
                        </div>
                    ) : isLoading ? (
                        <div className="flex justify-center py-24">
                            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                            <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between mb-1.5">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                        Attendance rate
                                    </span>
                                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                                        {rate}% <span className="text-xs font-normal text-slate-500">({markedCount}/{students.length} marked)</span>
                                    </span>
                                </div>
                                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-[#11224E] transition-[width] duration-300"
                                        style={{ width: `${rate}%` }}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-col gap-2">
                                {students.map((s) => (
                                    <div
                                        key={s.id}
                                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex-wrap"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <Avatar name={s.fullName} />
                                            <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                                {s.fullName}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {STATUSES.map((status) => {
                                                const isActive = draft[s.id] === status;
                                                const style = STATUS_STYLE[status];
                                                return (
                                                    <button
                                                        key={status}
                                                        onClick={() => setDraft((prev) => ({ ...prev, [s.id]: status }))}
                                                        className={`px-2.5 py-1 text-xs font-semibold rounded-full border transition-colors ${
                                                            isActive
                                                                ? style.active
                                                                : "bg-transparent text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                                                        }`}
                                                    >
                                                        {style.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                                {students.length === 0 && (
                                    <div className="flex flex-col items-center justify-center py-16 text-center">
                                        <UserCircle1 size={32} className="text-slate-300 mb-3" />
                                        <p className="text-sm text-slate-500">No students enrolled in this class.</p>
                                    </div>
                                )}
                            </div>

                            {students.length > 0 && (
                                <div className="flex justify-end">
                                    <Button color="primary" loading={saving} onClick={handleSave}>
                                        Save Attendance
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </PageShell>
        </PageTransition>
    );
}
