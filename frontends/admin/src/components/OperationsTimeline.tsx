"use client";

import { useMemo } from "react";
import { Calendar } from "@tailgrids/icons";
import { shortId } from "@/lib/shortId";
import { resolveChartColor } from "@/lib/chartColors";

export interface TimelineClass {
    id: string;
    title: string;
    scheduledFor: string;
    duration: number;
    status: "PENDING" | "APPROVED" | "ACTIVE" | "COMPLETED";
    teacherId: string;
    teacherName: string | null;
    batchName: string | null;
    subject: string | null;
    isEvaluation?: boolean;
}

const STATUS_META: Record<string, { color: string; label: string }> = {
    ACTIVE: { color: "red", label: "Live" },
    APPROVED: { color: "ocean", label: "Scheduled" },
    PENDING: { color: "ocean", label: "Scheduled" },
    COMPLETED: { color: "gray", label: "Completed" },
};

const ROW_H = 64;
const HEADER_H = 40;

function minutesSinceMidnight(d: Date) {
    return d.getHours() * 60 + d.getMinutes();
}

function fmtHour(m: number) {
    const h = Math.floor(m / 60);
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:00 ${ampm}`;
}

export function OperationsTimeline({
    classes,
    date,
    onSelect,
}: {
    classes: TimelineClass[];
    date: Date;
    onSelect: (c: TimelineClass) => void;
}) {
    const isToday = new Date().toDateString() === date.toDateString();

    const dayClasses = useMemo(
        () =>
            classes.filter((c) => new Date(c.scheduledFor).toDateString() === date.toDateString()),
        [classes, date],
    );

    const { windowStart, windowEnd } = useMemo(() => {
        if (dayClasses.length === 0) return { windowStart: 8 * 60, windowEnd: 20 * 60 };
        let min = Infinity;
        let max = -Infinity;
        dayClasses.forEach((c) => {
            const start = minutesSinceMidnight(new Date(c.scheduledFor));
            const end = start + (c.duration || 60);
            min = Math.min(min, start);
            max = Math.max(max, end);
        });
        return {
            windowStart: Math.max(0, Math.floor(min / 60) * 60 - 60),
            windowEnd: Math.min(24 * 60, Math.ceil(max / 60) * 60 + 60),
        };
    }, [dayClasses]);

    const totalMinutes = windowEnd - windowStart;
    const hourMarks = useMemo(() => {
        const marks: number[] = [];
        for (let m = windowStart; m <= windowEnd; m += 60) marks.push(m);
        return marks;
    }, [windowStart, windowEnd]);

    const rows = useMemo(() => {
        const byTeacher = new Map<
            string,
            { teacherId: string; teacherName: string; subject: string | null; items: TimelineClass[] }
        >();
        dayClasses.forEach((c) => {
            const key = c.teacherId || "unknown";
            if (!byTeacher.has(key)) {
                byTeacher.set(key, {
                    teacherId: key,
                    teacherName: c.teacherName || "Unassigned",
                    subject: c.subject,
                    items: [],
                });
            }
            byTeacher.get(key)!.items.push(c);
        });
        return Array.from(byTeacher.values()).sort((a, b) =>
            a.teacherName.localeCompare(b.teacherName),
        );
    }, [dayClasses]);

    const nowOffset = isToday
        ? ((minutesSinceMidnight(new Date()) - windowStart) / totalMinutes) * 100
        : null;

    if (rows.length === 0) {
        return (
            <div
                className="rounded-2xl border p-8 text-center"
                style={{ borderColor: "var(--border)" }}
            >
                <div className="flex flex-col items-center gap-2">
                    <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: "#F1F5F9", color: "#64748B" }}>
                        <Calendar size={24} />
                    </div>
                    <p className="text-sm text-slate-500">
                        No classes scheduled for this date.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="rounded-2xl border" style={{ borderColor: "var(--border)", overflow: "hidden" }}>
            <style jsx global>{`
                @keyframes opsLivePulse {
                    0%,
                    100% {
                        opacity: 1;
                    }
                    50% {
                        opacity: 0.5;
                    }
                }
            `}</style>
            <div className="flex">
                <div className="w-[200px] shrink-0 border-r border-[var(--border)]">
                    <div
                        className="flex items-center px-4 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)] border-b border-[var(--border)]"
                        style={{ height: HEADER_H }}
                    >
                        Teacher
                    </div>
                    {rows.map((row, i) => (
                        <div
                            key={row.teacherId}
                            className={`flex items-center gap-3 px-4 ${i !== 0 ? "border-t border-[var(--border)]" : ""}`}
                            style={{ height: ROW_H }}
                        >
                            <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0" style={{ backgroundColor: "#11224E", color: "#fff" }}>
                                {(row.teacherName || "?")[0].toUpperCase()}
                            </div>
                            <div style={{ minWidth: 0 }}>
                                <div className="flex items-center gap-1">
                                    <p className="text-sm font-semibold truncate">
                                        {row.teacherName}
                                    </p>
                                    <span className="text-xs font-mono rounded-full px-1.5 py-0.5 border border-slate-300 text-slate-500 shrink-0">
                                        {shortId(row.teacherId)}
                                    </span>
                                </div>
                                {row.subject && (
                                    <p className="text-xs text-slate-500 truncate">
                                        {row.subject}
                                    </p>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="relative flex-1 overflow-x-auto">
                    {nowOffset !== null && nowOffset >= 0 && nowOffset <= 100 && (
                        <div
                            className="absolute top-0 bottom-0 w-px z-20 pointer-events-none"
                            style={{ left: `${nowOffset}%`, background: resolveChartColor("red.6") }}
                        >
                            <div
                                className="absolute -top-1 -left-1 w-2 h-2 rounded-full"
                                style={{ background: resolveChartColor("red.6") }}
                            />
                        </div>
                    )}

                    <div
                        className="flex justify-between px-2 border-b border-[var(--border)]"
                        style={{ height: HEADER_H }}
                    >
                        {hourMarks.map((m) => (
                            <span key={m} className="text-xs font-semibold text-slate-500" style={{ alignSelf: "center" }}>
                                {fmtHour(m)}
                            </span>
                        ))}
                    </div>

                    {rows.map((row, i) => (
                        <div
                            key={row.teacherId}
                            className={`relative ${i !== 0 ? "border-t border-[var(--border)]" : ""}`}
                            style={{ height: ROW_H }}
                        >
                            <div className="absolute inset-0 flex justify-between px-2 pointer-events-none">
                                {hourMarks.map((m) => (
                                    <div key={m} className="w-px bg-[var(--border)] opacity-60" />
                                ))}
                            </div>
                            {row.items.map((c) => {
                                const start = minutesSinceMidnight(new Date(c.scheduledFor));
                                const left = ((start - windowStart) / totalMinutes) * 100;
                                const width = Math.max(
                                    ((c.duration || 60) / totalMinutes) * 100,
                                    5,
                                );
                                const meta = STATUS_META[c.status] || STATUS_META.APPROVED;
                                return (
                                    <div
                                        key={c.id}
                                        onClick={() => onSelect(c)}
                                        className="absolute top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 cursor-pointer hover:shadow-md hover:-translate-y-[calc(50%+1px)] transition-all overflow-hidden z-10"
                                        style={{
                                            left: `${left}%`,
                                            width: `${width}%`,
                                            minWidth: 92,
                                            background: resolveChartColor(`${meta.color}.6`),
                                        }}
                                        title={c.title}
                                    >
                                        {c.status === "ACTIVE" && (
                                            <span
                                                className="inline-block text-[10px] font-bold text-white rounded px-1.5 py-0.5 mb-0.5"
                                                style={{ backgroundColor: "#E11D48", animation: "opsLivePulse 1.8s ease-in-out infinite" }}
                                            >
                                                LIVE
                                            </span>
                                        )}
                                        <p className="text-xs font-bold truncate text-white">
                                            {c.batchName || c.title}
                                        </p>
                                        <p className="text-xs text-white/75 truncate">
                                            {c.title}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex items-center gap-5 px-4 py-2.5 border-t border-[var(--border)]">
                <div className="flex items-center gap-1.5">
                    <span
                        className="w-2 h-2 rounded-full inline-block"
                        style={{ background: resolveChartColor("red.6") }}
                    />
                    <span className="text-xs text-slate-500">
                        Live Sessions
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span
                        className="w-2 h-2 rounded-full inline-block"
                        style={{ background: resolveChartColor("ocean.6") }}
                    />
                    <span className="text-xs text-slate-500">
                        Scheduled
                    </span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span
                        className="w-2 h-2 rounded-full inline-block"
                        style={{ background: resolveChartColor("gray.5") }}
                    />
                    <span className="text-xs text-slate-500">
                        Completed
                    </span>
                </div>
            </div>
        </div>
    );
}
