"use client";

import { useMemo } from "react";
import { Calendar } from "@tailgrids/icons";
import { shortId } from "@/lib/shortId";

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

const STATUS_META: Record<string, { chip: string; label: string }> = {
    ACTIVE: { chip: "bg-red-600 text-white", label: "Live" },
    APPROVED: { chip: "bg-[#11224E] text-white", label: "Scheduled" },
    PENDING: { chip: "bg-[#11224E] text-white", label: "Scheduled" },
    COMPLETED: { chip: "bg-slate-500 text-white", label: "Completed" },
};

function minutesSinceMidnight(d: Date) {
    return d.getHours() * 60 + d.getMinutes();
}

function fmtTime(d: Date) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtHour(h: number) {
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12} ${ampm}`;
}

/**
 * Day run-sheet: the summary counts, an hourly load strip, then every session
 * of the day in start order (teacher and batch on each row). Replaces the old
 * teacher-lane swimlane; same props so callers are unchanged.
 */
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
            classes
                .filter((c) => new Date(c.scheduledFor).toDateString() === date.toDateString())
                .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()),
        [classes, date],
    );

    const counts = useMemo(
        () => ({
            live: dayClasses.filter((c) => c.status === "ACTIVE").length,
            scheduled: dayClasses.filter((c) => c.status === "APPROVED" || c.status === "PENDING").length,
            done: dayClasses.filter((c) => c.status === "COMPLETED").length,
        }),
        [dayClasses],
    );

    // Sessions started per hour, across the span of the day's classes.
    const load = useMemo(() => {
        if (dayClasses.length === 0) return { from: 8, bars: [] as { hour: number; n: number }[], max: 0 };
        const starts = dayClasses.map((c) => Math.floor(minutesSinceMidnight(new Date(c.scheduledFor)) / 60));
        const from = Math.max(0, Math.min(...starts));
        const to = Math.min(23, Math.max(...starts));
        const bars = [];
        for (let h = from; h <= to; h++) bars.push({ hour: h, n: starts.filter((s) => s === h).length });
        return { from, bars, max: Math.max(...bars.map((b) => b.n), 1) };
    }, [dayClasses]);

    if (dayClasses.length === 0) {
        return (
            <div className="rounded-xl border border-slate-200 p-8 text-center dark:border-slate-800">
                <div className="flex flex-col items-center gap-2">
                    <Calendar size={24} className="text-slate-400" />
                    <p className="text-sm text-slate-500">No classes scheduled for this date.</p>
                </div>
            </div>
        );
    }

    const nowMin = minutesSinceMidnight(new Date());
    // First upcoming row (today only) - the "Now" rule sits above it.
    const nowIndex = isToday
        ? dayClasses.findIndex((c) => minutesSinceMidnight(new Date(c.scheduledFor)) + (c.duration || 60) > nowMin)
        : -1;

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40">
            <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {[
                    { label: "Live", value: counts.live },
                    { label: "Scheduled", value: counts.scheduled },
                    { label: "Completed", value: counts.done },
                ].map((s) => (
                    <div key={s.label} className="px-4 py-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{s.label}</p>
                        <p className="text-xl font-semibold tabular-nums text-[#11224E] dark:text-white">{s.value}</p>
                    </div>
                ))}
            </div>

            <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Sessions starting per hour</p>
                <div className="flex h-14 items-end gap-1" aria-hidden="true">
                    {load.bars.map((b) => (
                        <div key={b.hour} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
                            <div
                                className={`w-full rounded-sm ${b.n > 0 ? "bg-[#11224E]" : "bg-slate-200 dark:bg-slate-800"}`}
                                style={{ height: `${Math.max((b.n / load.max) * 32, b.n > 0 ? 6 : 2)}px` }}
                            />
                            <span className="text-[10px] text-slate-500">{fmtHour(b.hour)}</span>
                        </div>
                    ))}
                </div>
            </div>

            <ol className="divide-y divide-slate-200 dark:divide-slate-800">
                {dayClasses.map((c, i) => {
                    const start = new Date(c.scheduledFor);
                    const end = new Date(start.getTime() + (c.duration || 60) * 60000);
                    const meta = STATUS_META[c.status] || STATUS_META.APPROVED;
                    return (
                        <li key={c.id}>
                            {i === nowIndex && (
                                <div className="flex items-center gap-2 bg-slate-50 px-4 py-1 dark:bg-slate-800/40">
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-[#F87B1B]">Now</span>
                                    <span className="h-px flex-1 bg-[#F87B1B]" />
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => onSelect(c)}
                                className="grid w-full grid-cols-[92px_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,200px)_auto] dark:hover:bg-slate-800/40"
                            >
                                <span className="text-sm font-semibold tabular-nums text-[#11224E] dark:text-white">
                                    {fmtTime(start)}
                                    <span className="block text-xs font-normal text-slate-500">to {fmtTime(end)}</span>
                                </span>
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-semibold">{c.batchName || c.title}</span>
                                    <span className="block truncate text-xs text-slate-500">
                                        {c.batchName ? c.title : c.subject || ""}
                                    </span>
                                </span>
                                <span className="hidden min-w-0 sm:block">
                                    <span className="block truncate text-sm">{c.teacherName || "Unassigned"}</span>
                                    <span className="font-mono text-[11px] text-slate-400">{shortId(c.teacherId)}</span>
                                </span>
                                <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.chip}`}>
                                    {meta.label}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}
