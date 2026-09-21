"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, CalendarTime, User2 } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Divider } from "@/components/ui/FormFields";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { resolveChartColor } from "@/lib/chartColors";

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
    ABSENT: colors.danger,
};

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

export interface DetailClass {
    id: string;
    title: string;
    scheduledFor: string;
    duration: number;
    status: "PENDING" | "APPROVED" | "ACTIVE" | "COMPLETED";
    teacherId: string;
    teacherName: string | null;
    batchName: string | null;
    subject: string | null;
    grade?: string | null;
    isEvaluation?: boolean;
}

const statusColors: Record<string, string> = {
    PENDING: "#64748B",
    APPROVED: colors.primary,
    ACTIVE: "#0ca678",
    COMPLETED: resolveChartColor("cyan.6"),
};

function Badge({ children, color, outline }: { children: React.ReactNode; color: string; outline?: boolean }) {
    return (
        <span
            className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5"
            style={
                outline
                    ? { border: `1px solid #CBD5E1`, color: "#64748B" }
                    : { backgroundColor: color, color: "#fff" }
            }
        >
            {children}
        </span>
    );
}

// Mirrors the backend gate in scheduling-service's adminObserveRoom exactly:
// an admin can only walk into the LiveKit room once a real teacher has
// started it (status ACTIVE), or for evaluation classes (no assigned
// teacher runs those from a dashboard, so admin is allowed to start/join
// them directly while still scheduled and not expired).
export function canObserverJoin(
    c: Pick<DetailClass, "status" | "isEvaluation" | "scheduledFor" | "duration">,
) {
    if (c.status === "ACTIVE") return true;
    if (c.isEvaluation && (c.status === "APPROVED" || c.status === "PENDING")) {
        const scheduledEnd = new Date(new Date(c.scheduledFor).getTime() + c.duration * 60000);
        return scheduledEnd > new Date();
    }
    return false;
}

/**
 * Single "click a class" modal for the admin schedule: always shows class
 * info, adds a Join button only when canObserverJoin allows it, and merges
 * in the completed-class attendance report (previously a separate
 * ClassReportModal) so there's one place to look regardless of status.
 */
export function ClassDetailModal({
    opened,
    onClose,
    entry,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    entry: DetailClass | null;
    token: string;
}) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<AttendanceRow[]>([]);
    const [durationMinutes, setDurationMinutes] = useState<number | null>(null);

    const isCompleted = entry?.status === "COMPLETED";

    useEffect(() => {
        if (!opened || !entry || entry.status !== "COMPLETED") {
            setRows([]);
            setDurationMinutes(null);
            return;
        }
        setLoading(true);
        apiFetch(`/classes/${entry.id}/attendance`, token)
            .then((data) => {
                setRows(data.attendance || []);
                setDurationMinutes(data.classDurationMinutes ?? null);
            })
            .catch(() => setRows([]))
            .finally(() => setLoading(false));
    }, [opened, entry, token]);

    if (!entry) return null;

    const canJoin = canObserverJoin(entry);

    return (
        <Modal opened={opened} onClose={onClose} title={entry.title} size="640px">
            <div className="flex flex-col gap-2 mb-4">
                <div className="flex items-center gap-1.5">
                    <Badge color={statusColors[entry.status] || "#64748B"}>{entry.status}</Badge>
                    {entry.isEvaluation && <Badge color="#be4bdb">Evaluation</Badge>}
                </div>
                <div className="flex items-center gap-1.5">
                    <User2 size={14} className="text-[var(--text-muted)]" />
                    <span className="text-sm">
                        {entry.teacherName || "Unassigned"}{" "}
                        <span className="text-xs text-slate-500 font-mono">[{shortId(entry.teacherId)}]</span>
                    </span>
                </div>
                {(entry.batchName || entry.subject || entry.grade) && (
                    <div className="flex items-center gap-1.5">
                        {entry.batchName && <Badge color="#F87B1B">{entry.batchName}</Badge>}
                        {entry.subject && <Badge color="#64748B">{entry.subject}</Badge>}
                        {entry.grade && <Badge color="#64748B" outline>{entry.grade}</Badge>}
                    </div>
                )}
                <div className="flex items-center gap-1.5">
                    <CalendarTime size={14} className="text-[var(--text-muted)]" />
                    <span className="text-sm text-slate-500">
                        {new Date(entry.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                        {entry.duration}min
                    </span>
                </div>
            </div>

            {canJoin && (
                <Button
                    fullWidth
                    className="mb-4"
                    leftSection={<Eye size={14} />}
                    onClick={() => router.push(`/classroom/${entry.id}?title=${encodeURIComponent(entry.title)}`)}
                >
                    Join as Observer
                </Button>
            )}
            {!canJoin && !isCompleted && (
                <p className="text-xs text-slate-500 mb-4">
                    {entry.isEvaluation
                        ? "This evaluation class hasn't started yet or has expired."
                        : "Only the assigned teacher can start this class from their own dashboard - it'll be joinable here once live."}
                </p>
            )}

            {isCompleted && <div className="mb-4"><Divider label="Attendance" /></div>}
            {isCompleted &&
                (loading ? (
                    <div className="flex justify-center py-8">
                        <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                    </div>
                ) : rows.length === 0 ? (
                    <div className="flex flex-col items-center py-8 gap-1">
                        <p className="text-sm text-slate-500">
                            No attendance data recorded for this class.
                        </p>
                    </div>
                ) : (
                    <>
                        {durationMinutes != null && (
                            <p className="text-sm text-slate-500 mb-3">
                                Scheduled duration: {durationMinutes} min
                            </p>
                        )}
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b text-left" style={{ borderColor: "var(--border)" }}>
                                    <th className="py-2 font-medium text-slate-500">Name</th>
                                    <th className="py-2 font-medium text-slate-500">Role</th>
                                    <th className="py-2 font-medium text-slate-500">Time in class</th>
                                    <th className="py-2 font-medium text-slate-500">%</th>
                                    <th className="py-2 font-medium text-slate-500">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r) => (
                                    <tr key={r.userId} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                                        <td className="py-2">
                                            {r.fullName}{" "}
                                            <span className="text-xs text-slate-500 font-mono">[{shortId(r.userId)}]</span>
                                        </td>
                                        <td className="py-2 capitalize">{r.role || "-"}</td>
                                        <td className="py-2">{formatDuration(r.totalSeconds)}</td>
                                        <td className="py-2">{r.percentage}%</td>
                                        <td className="py-2">
                                            <Badge color={STATUS_HEX[r.status]}>{r.status}</Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </>
                ))}
        </Modal>
    );
}
