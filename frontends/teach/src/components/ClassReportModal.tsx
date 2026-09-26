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
    PRESENT: "#059669",
    PARTIAL: "#F59E0B",
    ABSENT: "#dc2626",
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
                    <p className="pb-2 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {rows.length} {rows.length === 1 ? "participant" : "participants"}
                        {durationMinutes != null ? ` · scheduled ${durationMinutes} min` : ""}
                    </p>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                        {rows.map((r) => (
                            <li key={r.userId} className="py-3">
                                <div className="flex items-center gap-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                            {r.fullName} <span className="font-mono text-[11px] font-normal text-slate-400">[{shortId(r.userId)}]</span>
                                        </p>
                                        <p className="mt-0.5 text-xs text-slate-500 capitalize">
                                            {(r.role || "-").toLowerCase()} · {formatDuration(r.totalSeconds)} in class
                                        </p>
                                    </div>
                                    <span className="shrink-0 text-sm font-bold tabular-nums text-slate-900 dark:text-white">{r.percentage}%</span>
                                    <span className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white" style={{ backgroundColor: STATUS_HEX[r.status] }}>
                                        {r.status}
                                    </span>
                                </div>
                                <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div className="h-full rounded-full bg-[#11224E] dark:bg-slate-300" style={{ width: `${Math.min(100, Math.max(0, Number(r.percentage) || 0))}%` }} />
                                </div>
                            </li>
                        ))}
                    </ul>

                </>
            )}
        </Modal>
    );
}
