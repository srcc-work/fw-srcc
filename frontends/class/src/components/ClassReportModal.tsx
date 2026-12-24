"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/portal";

interface AttendanceRow {
    userId: string;
    fullName: string;
    role: string | null;
    totalSeconds: number;
    percentage: number;
    status: "PRESENT" | "PARTIAL" | "ABSENT";
}

const STATUS_HEX: Record<AttendanceRow["status"], string> = {
    PRESENT: "#11224E",
    PARTIAL: "#CA8A04",
    ABSENT: "#DC2626",
};

const STATUS_LABEL: Record<AttendanceRow["status"], string> = {
    PRESENT: "Present",
    PARTIAL: "Partial Attendance",
    ABSENT: "Absent",
};

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

/**
 * Student-facing "My Attendance" view for a completed class - the same
 * `/classes/:classId/attendance` endpoint used by teach's ClassReportModal,
 * but the backend already scopes non-owner/admin callers to just their own
 * row, so this renders a single-row personal summary instead of a roster
 * table.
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
    const [row, setRow] = useState<AttendanceRow | null>(null);
    const [durationMinutes, setDurationMinutes] = useState<number | null>(null);

    useEffect(() => {
        if (!opened || !classId) return;
        setLoading(true);
        apiFetch(`/classes/${classId}/attendance`, token)
            .then((data) => {
                setRow(data.attendance?.[0] || null);
                setDurationMinutes(data.classDurationMinutes ?? null);
            })
            .catch(() => setRow(null))
            .finally(() => setLoading(false));
    }, [opened, classId, token]);

    return (
        <Modal opened={opened} onClose={onClose} title={`My attendance${classTitle ? ` - ${classTitle}` : ""}`} size="sm">
            {loading ? (
                <div className="flex justify-center py-8">
                    <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                </div>
            ) : !row ? (
                <p className="py-8 text-center text-sm text-slate-500">No attendance recorded for this class yet.</p>
            ) : (
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Attendance</p>
                    <p className="mt-1 text-5xl font-bold tabular-nums text-[#11224E] dark:text-white">{row.percentage}%</p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(row.percentage, 100)}%`, backgroundColor: STATUS_HEX[row.status] }} />
                    </div>
                    <dl className="mt-6 divide-y divide-slate-100 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        <div className="flex items-center justify-between py-3">
                            <dt className="text-sm text-slate-500">Status</dt>
                            <dd className="text-sm font-semibold" style={{ color: STATUS_HEX[row.status] }}>{STATUS_LABEL[row.status]}</dd>
                        </div>
                        <div className="flex items-center justify-between py-3">
                            <dt className="text-sm text-slate-500">Time in class</dt>
                            <dd className="text-sm font-semibold text-slate-900 dark:text-white">{formatDuration(row.totalSeconds)}</dd>
                        </div>
                        {durationMinutes != null && (
                            <div className="flex items-center justify-between py-3">
                                <dt className="text-sm text-slate-500">Scheduled</dt>
                                <dd className="text-sm font-semibold text-slate-900 dark:text-white">{durationMinutes} min</dd>
                            </div>
                        )}
                    </dl>
                </div>
            )}
        </Modal>
    );
}
