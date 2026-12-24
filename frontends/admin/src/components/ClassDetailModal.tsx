"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/portal";
import { classPlace } from "@/lib/format";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";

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
    ABSENT: colors.danger,
};

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

export interface DetailClass {
    mode?: "ONLINE" | "OFFLINE";
    roomName?: string | null;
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
    PENDING: colors.primary,
    APPROVED: colors.primary,
    ACTIVE: "#DC2626",
    COMPLETED: "#64748B",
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

    const canJoin = !classPlace(entry) && canObserverJoin(entry);

    const facts: { label: string; value: React.ReactNode }[] = [
        {
            label: "Teacher",
            value: (
                <>
                    {entry.teacherName || "Unassigned"}{" "}
                    <span className="font-mono text-xs text-slate-500">[{shortId(entry.teacherId)}]</span>
                </>
            ),
        },
        { label: "Batch", value: entry.batchName || "-" },
        { label: "Subject", value: [entry.subject, entry.grade].filter(Boolean).join(" · ") || "-" },
        {
            label: "When",
            value: new Date(entry.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }),
        },
        { label: "Duration", value: `${entry.duration} min` },
        { label: "Where", value: classPlace(entry) ?? "Online" },
    ];

    return (
        <Modal opened={opened} onClose={onClose} title={entry.title} size="560px" placement="drawer">
            <div className="mb-4 flex items-center gap-1.5">
                <Badge color={statusColors[entry.status] || "#64748B"}>{entry.status}</Badge>
                {entry.isEvaluation && <Badge color="#F87B1B">Evaluation</Badge>}
            </div>

            <dl className="mb-5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {facts.map((f) => (
                    <div key={f.label} className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 px-4 py-2.5">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{f.label}</dt>
                        <dd className="min-w-0 text-sm">{f.value}</dd>
                    </div>
                ))}
            </dl>

            {canJoin && (
                <Button
                    fullWidth
                    className="mb-5"
                    leftSection={<Eye size={14} />}
                    onClick={() => router.push(`/classroom/${entry.id}?title=${encodeURIComponent(entry.title)}`)}
                >
                    Join as Observer
                </Button>
            )}
            {!canJoin && !isCompleted && (
                <p className="mb-4 text-xs text-slate-500">
                    {entry.isEvaluation
                        ? "This evaluation class hasn't started yet or has expired."
                        : classPlace(entry)
                        ? "This class is held in a room. It is marked done when the teacher saves attendance."
                        : "Only the assigned teacher can start this class from their own dashboard - it'll be joinable here once live."}
                </p>
            )}

            {isCompleted && (
                <section>
                    <div className="mb-2 flex items-baseline justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Attendance</h3>
                        {durationMinutes != null && (
                            <span className="text-xs text-slate-500">Scheduled {durationMinutes} min</span>
                        )}
                    </div>
                    {loading ? (
                        <div className="flex justify-center py-8">
                            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                        </div>
                    ) : rows.length === 0 ? (
                        <p className="py-6 text-center text-sm text-slate-500">No attendance data recorded for this class.</p>
                    ) : (
                        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                            {rows.map((r) => (
                                <li key={r.userId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-medium">
                                            {r.fullName}{" "}
                                            <span className="font-mono text-xs font-normal text-slate-500">[{shortId(r.userId)}]</span>
                                        </p>
                                        <div className="mt-1.5 flex items-center gap-2">
                                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                                <div
                                                    className="h-full"
                                                    style={{ width: `${Math.min(100, Math.max(0, r.percentage))}%`, backgroundColor: STATUS_HEX[r.status] }}
                                                />
                                            </div>
                                            <span className="text-xs tabular-nums text-slate-500">
                                                {r.percentage}% · {formatDuration(r.totalSeconds)} · <span className="capitalize">{r.role || "-"}</span>
                                            </span>
                                        </div>
                                    </div>
                                    <Badge color={STATUS_HEX[r.status]}>{r.status}</Badge>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}
        </Modal>
    );
}
