"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { User2 } from "@tailgrids/icons";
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
    PRESENT: "#0D9488",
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

function RingProgress({ value, color, size = 120, thickness = 10 }: { value: number; color: string; size?: number; thickness?: number }) {
    const radius = (size - thickness) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - Math.min(value, 100) / 100);
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
                <circle cx={size / 2} cy={size / 2} r={radius} stroke="#E2E8F0" strokeWidth={thickness} fill="none" className="dark:opacity-20" />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={color}
                    strokeWidth={thickness}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center font-bold text-lg">
                {value}%
            </div>
        </div>
    );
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
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <div className="flex items-center gap-2">
                    <User2 size={18} />
                    <span className="font-bold">My Attendance{classTitle ? ` - ${classTitle}` : ""}</span>
                </div>
            }
            size="md"
        >
            {loading ? (
                <div className="flex justify-center items-center py-8">
                    <span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                </div>
            ) : !row ? (
                <div className="flex flex-col items-center gap-1 py-8">
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        No attendance recorded for this class yet.
                    </p>
                </div>
            ) : (
                <div className="flex flex-col items-center gap-3 py-4">
                    <RingProgress value={row.percentage} color={STATUS_HEX[row.status]} />
                    <span
                        className="text-sm font-semibold rounded-full px-3 py-1.5"
                        style={{ backgroundColor: `${STATUS_HEX[row.status]}1A`, color: STATUS_HEX[row.status] }}
                    >
                        {STATUS_LABEL[row.status]}
                    </span>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        You were present for {formatDuration(row.totalSeconds)}
                        {durationMinutes != null ? ` of ${durationMinutes} min scheduled` : ""}
                    </p>
                </div>
            )}
        </Modal>
    );
}
