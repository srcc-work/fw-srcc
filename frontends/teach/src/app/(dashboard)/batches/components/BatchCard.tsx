"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { resolveChartColor } from "@/lib/chartColors";
import { Calendar, UserMultiple1, CalendarTime } from "@tailgrids/icons";
import type { BatchLiveState } from "@/lib/batchLiveState";

// Deterministic (not Math.random - SSR-unsafe) subject accent color, so the
// same subject always gets the same color across renders/reloads.
const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) {
        hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    }
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

// Only solo/duo/squad are real batchSizePreference values (schema.ts) - a
// Stitch mockup used "Trio" for 3, which isn't a real enum value, so 3 also
// reads as Squad here.
function sizeLabel(count: number) {
    if (count <= 1) return "Solo";
    if (count === 2) return "Duo";
    return "Squad";
}

function activeDayEntries(availability: any) {
    return Object.entries(availability || {}).filter(([, v]: any) => v?.enabled);
}

function scheduleSummary(availability: any): string {
    const activeDays = activeDayEntries(availability);
    if (activeDays.length === 0) return "Flexible timing";
    const dayNames = activeDays.map(([day]) => day.substring(0, 3)).join(", ");
    const first = activeDays[0][1] as any;
    const slot = first.slots?.[0] || first;
    return `${dayNames} · ${slot.from}-${slot.to}`;
}

function Badge({ children, color, variant = "light" }: { children: React.ReactNode; color: string; variant?: "light" | "outline" | "filled" }) {
    const style: React.CSSProperties =
        variant === "outline"
            ? { backgroundColor: "transparent", color, border: `1px solid ${color}66` }
            : { backgroundColor: color, color: "#FFFFFF" };
    return (
        <span className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2.5 py-0.5 shrink-0" style={style}>
            {children}
        </span>
    );
}

export interface BatchCardBatch {
    id: string;
    grade: string;
    subject: string;
    name: string;
    description?: string | null;
    cohortId?: string | null;
    sectionName?: string | null;
    isCompleted?: boolean;
    studentCount?: number;
    maxStudents?: number;
    teacherPaymentRate?: number | null;
    availability?: any;
    students?: { id: string; name?: string; email?: string }[];
}

export function BatchCard({
    batch,
    live,
    startingDm,
    onSelectStudent,
    onMessageStudent,
}: {
    batch: BatchCardBatch;
    live?: BatchLiveState;
    startingDm: string | null;
    onSelectStudent: (student: any) => void;
    onMessageStudent: (studentId: string) => void;
}) {
    const router = useRouter();
    const [detailsOpen, setDetailsOpen] = useState(false);
    const accent = accentForSubject(batch.subject || "");
    const accentHex = resolveChartColor(`${accent}.6`);
    const accentDark = resolveChartColor(`${accent}.9`);
    const accentPale = resolveChartColor(`${accent}.0`);
    const accentBorder = resolveChartColor(`${accent}.2`);
    const isImminent = live?.state === "live" || live?.state === "soon";
    const students = batch.students || [];

    // No badge on completed batches - the Completed chip below covers it, and a
    // stale "Tomorrow"/"Ongoing" next to it would be contradictory.
    const badge = batch.isCompleted
        ? null
        : live?.state === "live"
          ? { label: "Ongoing", color: "#0ca678" }
          : live?.state === "soon"
            ? { label: `Starts in ${live.minutesUntil}m`, color: "#F87B1B" }
            : live?.state === "later-today"
              ? { label: "Later today", color: "#64748B" }
              : live?.state === "tomorrow"
                ? { label: "Tomorrow", color: "#64748B" }
                : null;

    return (
        <>
            <div
                role="button"
                tabIndex={0}
                onClick={() => setDetailsOpen(true)}
                onKeyDown={(e) => e.key === "Enter" && setDetailsOpen(true)}
                className="flex flex-col gap-4 p-5 rounded-2xl cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-lg"
                style={{
                    background: isImminent ? accentDark : accentPale,
                    border: isImminent ? "none" : `1px solid ${accentBorder}`,
                }}
            >
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <p className="font-bold text-base" style={{ color: isImminent ? "white" : "var(--text-primary)" }}>
                            {batch.grade} {batch.subject}
                        </p>
                        <p className="text-xs" style={{ color: isImminent ? "rgba(255,255,255,0.75)" : "var(--text-muted)" }}>
                            {batch.name}
                        </p>
                    </div>
                    <div className="flex items-center gap-1 flex-nowrap shrink-0">
                        {batch.sectionName && (
                            <Badge color={isImminent ? "#FFFFFF" : "#64748B"} variant={isImminent ? "filled" : "outline"}>
                                Section {batch.sectionName}
                            </Badge>
                        )}
                        {batch.isCompleted && (
                            <Badge color={isImminent ? "#FFFFFF" : "#64748B"} variant={isImminent ? "filled" : "light"}>
                                Completed
                            </Badge>
                        )}
                        {badge && (
                            <Badge color={badge.color} variant="filled">
                                {badge.label}
                            </Badge>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-1.5 flex-nowrap">
                    <Calendar
                        size={14}
                        style={{ opacity: 0.7, flexShrink: 0, color: isImminent ? "white" : "var(--text-muted)" }}
                    />
                    <p className="text-xs truncate" style={{ color: isImminent ? "rgba(255,255,255,0.85)" : "var(--text-muted)" }}>
                        {scheduleSummary(batch.availability)}
                    </p>
                </div>

                <div className="flex items-end justify-between mt-auto">
                    <div className="flex items-center">
                        {students.slice(0, 3).map((s, i) => (
                            <div
                                key={s.id}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0"
                                style={{
                                    marginLeft: i === 0 ? 0 : -8,
                                    border: `2px solid ${isImminent ? accentDark : "var(--surface-card)"}`,
                                    backgroundColor: isImminent ? "#FFFFFF" : accentHex,
                                    color: isImminent ? accentHex : "#FFFFFF",
                                }}
                            >
                                {(s.name || s.email || "?")[0].toUpperCase()}
                            </div>
                        ))}
                        {students.length > 3 && (
                            <div
                                className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 bg-slate-500 text-white"
                                style={{ marginLeft: -8 }}
                            >
                                +{students.length - 3}
                            </div>
                        )}
                    </div>
                    <div className="flex flex-col items-end">
                        <p className="text-xs font-bold" style={{ color: isImminent ? "white" : "var(--text-primary)" }}>
                            {sizeLabel(batch.maxStudents || students.length)}
                        </p>
                        <p className="text-xs" style={{ color: isImminent ? "rgba(255,255,255,0.75)" : "var(--text-muted)" }}>
                            {students.length} enrolled
                        </p>
                    </div>
                </div>
            </div>

            <Modal
                opened={detailsOpen}
                onClose={() => setDetailsOpen(false)}
                title={<span className="font-bold">{batch.grade} {batch.subject} - {batch.name}</span>}
                size="lg"
            >
                <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 flex-wrap">
                        <Badge color={resolveChartColor("cyan.6")}>{batch.grade}</Badge>
                        <Badge color={accentHex}>{batch.subject}</Badge>
                        <Badge color="#64748B">{sizeLabel(batch.maxStudents || students.length)}</Badge>
                        {batch.isCompleted && <Badge color="#64748B">Completed</Badge>}
                        {batch.teacherPaymentRate ? (
                            <Badge color="#0ca678">You earn ₹{batch.teacherPaymentRate}/mo</Badge>
                        ) : null}
                    </div>

                    {batch.description && (
                        <p className="text-sm text-slate-500">{batch.description}</p>
                    )}

                    <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold uppercase text-slate-500 shrink-0">Weekly schedule</span>
                        <div className="h-px bg-slate-200 dark:bg-slate-700 flex-1" />
                    </div>
                    {activeDayEntries(batch.availability).length === 0 ? (
                        <p className="text-sm text-slate-500">Flexible timing</p>
                    ) : (
                        <div className="flex flex-col gap-1.5">
                            {activeDayEntries(batch.availability).map(([day, v]: [string, any]) => {
                                const slots = v.slots || (v.from && v.to ? [v] : []);
                                return (
                                    <div key={day} className="flex items-center gap-2 flex-nowrap">
                                        <span className="text-xs font-semibold text-slate-500 shrink-0" style={{ width: 45 }}>
                                            {day.substring(0, 3).toUpperCase()}
                                        </span>
                                        <div className="flex items-center gap-1 flex-wrap">
                                            {slots.map((s: any, i: number) => (
                                                <span
                                                    key={i}
                                                    className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5"
                                                    style={{ backgroundColor: "#64748B", color: "#FFFFFF" }}
                                                >
                                                    <CalendarTime size={12} />
                                                    {s.from} - {s.to}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                    <Button
                        size="xs"
                        variant="outline"
                        leftSection={<Calendar size={14} />}
                        onClick={() => router.push(`/schedule?batchId=${batch.id}`)}
                    >
                        View on full schedule
                    </Button>

                    <div className="flex items-center gap-3">
                        <span className="text-xs font-semibold uppercase text-slate-500 shrink-0">Enrolled students ({students.length})</span>
                        <div className="h-px bg-slate-200 dark:bg-slate-700 flex-1" />
                    </div>
                    {students.length === 0 ? (
                        <div className="flex items-center gap-2 text-slate-500">
                            <div className="w-6 h-6 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800">
                                <UserMultiple1 size={12} />
                            </div>
                            <p className="text-sm">No students enrolled yet.</p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {students.map((s) => (
                                <div key={s.id} className="flex items-center justify-between gap-2 flex-nowrap">
                                    <div className="flex items-center gap-2.5 flex-nowrap min-w-0">
                                        <div
                                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0"
                                            style={{ backgroundColor: accentHex, color: "#FFFFFF" }}
                                        >
                                            {(s.name || s.email || "?")[0].toUpperCase()}
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <p className="text-sm font-semibold truncate">{s.name || "Unknown Student"}</p>
                                            <p className="text-xs text-slate-500 truncate">{s.email}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                                        <Button size="xs" variant="light" color={accentHex} onClick={() => onSelectStudent(s)}>
                                            Profile
                                        </Button>
                                        <Button
                                            size="xs"
                                            variant="filled"
                                            color={accentHex}
                                            loading={startingDm === s.id}
                                            onClick={() => onMessageStudent(s.id)}
                                        >
                                            Message
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </Modal>
        </>
    );
}
