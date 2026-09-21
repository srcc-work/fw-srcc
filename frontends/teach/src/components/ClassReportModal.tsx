"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { User2 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";

interface AttendanceRow {
    userId: string;
    fullName: string;
    role: string | null;
    totalSeconds: number;
    percentage: number;
    status: "PRESENT" | "PARTIAL" | "ABSENT";
}

const STATUS_HEX: Record<AttendanceRow["status"], string> = {
    PRESENT: "#0ca678",
    PARTIAL: "#F59E0B",
    ABSENT: "#e03131",
};

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

/**
 * Class report: per-student attendance (Present >80%, Partial 40-80%,
 * Absent <40% of the class's scheduled duration) - reads the Phase 7
 * attendance endpoint. Shown for completed classes from the schedule list.
 */
export function ClassReportModal({
    opened,
    onClose,
    classId,
    classTitle,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    classId: string | null;
    classTitle?: string;
    token: string;
}) {
    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<AttendanceRow[]>([]);
    const [durationMinutes, setDurationMinutes] = useState<number | null>(null);

    useEffect(() => {
        if (!opened || !classId) return;
        setLoading(true);
        apiFetch(`/classes/${classId}/attendance`, token)
            .then((data) => {
                setRows(data.attendance || []);
                setDurationMinutes(data.classDurationMinutes ?? null);
            })
            .catch(() => setRows([]))
            .finally(() => setLoading(false));
    }, [opened, classId, token]);

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <span className="flex items-center gap-2">
                    <User2 size={18} />
                    <span className="font-bold">Class Report{classTitle ? ` - ${classTitle}` : ""}</span>
                </span>
            }
            size="lg"
        >
            {loading ? (
                <div className="flex justify-center py-10">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                </div>
            ) : rows.length === 0 ? (
                <div className="flex flex-col items-center py-10 gap-1">
                    <p className="text-sm text-slate-500">No attendance data recorded for this class.</p>
                </div>
            ) : (
                <>
                    {durationMinutes != null && (
                        <p className="text-sm text-slate-500 mb-2.5">Scheduled duration: {durationMinutes} min</p>
                    )}
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 dark:border-slate-700">
                                    <th className="text-left font-semibold py-2 px-2">Name</th>
                                    <th className="text-left font-semibold py-2 px-2">Role</th>
                                    <th className="text-left font-semibold py-2 px-2">Time in class</th>
                                    <th className="text-left font-semibold py-2 px-2">%</th>
                                    <th className="text-left font-semibold py-2 px-2">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.userId} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                        <td className="py-2 px-2">
                                            {r.fullName}{" "}
                                            <span className="text-xs text-slate-500 font-mono">[{shortId(r.userId)}]</span>
                                        </td>
                                        <td className="py-2 px-2 capitalize">{r.role || "-"}</td>
                                        <td className="py-2 px-2">{formatDuration(r.totalSeconds)}</td>
                                        <td className="py-2 px-2">{r.percentage}%</td>
                                        <td className="py-2 px-2">
                                            <span
                                                className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5 text-white"
                                                style={{ backgroundColor: STATUS_HEX[r.status] }}
                                            >
                                                {r.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </Modal>
    );
}
