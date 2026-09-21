"use client";
import React, { useMemo, useState } from "react";
import useSWR from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { useRouter } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { Video as IconVideo, Play as IconPlayerPlay, UserMultiple1 as IconUsers, Filter as IconFilter, CalendarTime as IconCalendar, OpenBook as IconBook, User2 as IconTeacher } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { StatCard } from "@/components/ui/StatCard";
import { resolveChartColor } from "@/lib/chartColors";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { RecordingThumb } from "@/components/ui/RecordingThumb";
import { ApiErrorState } from "@/components/ApiErrorState";

const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

const PAGE_SIZE = 12;

const fetchBatches = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/batches", data.session.access_token);
    return res.batches || [];
};

export default function StudentRecordings() {
    const { classes } = useStudent();
    const router = useRouter();
    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    const { mutate,  error,  data: batchesData } = useSWR("/student/batches", fetchBatches);
    const batchMap = useMemo(() => {
        const map: Record<string, any> = {};
        (batchesData || []).forEach((b: any) => {
            map[b.id] = b;
        });
        return map;
    }, [batchesData]);

    const recordings = (classes || []).filter(
        (c) => c.status === "COMPLETED" || (c as any).recordingUrl,
    );

    const subjectOptions = useMemo(
        () =>
            Array.from(
                new Set(
                    recordings
                        .map((c: any) => batchMap[c.batchId || ""]?.subject)
                        .filter(Boolean),
                ),
            ) as string[],
        [recordings, batchMap],
    );

    const latestRecording = useMemo(() => {
        if (recordings.length === 0) return null;
        return [...recordings].sort(
            (a: any, b: any) => new Date(b.scheduledFor || b.createdAt || 0).getTime() - new Date(a.scheduledFor || a.createdAt || 0).getTime(),
        )[0];
    }, [recordings]);

    const thisWeekCount = useMemo(() => {
        const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        return recordings.filter((c: any) => new Date(c.scheduledFor || c.createdAt || 0).getTime() >= weekAgo).length;
    }, [recordings]);

    const filtered = useMemo(() => {
        return recordings
            .filter((c: any) => {
                if (subjectFilter) {
                    const subj = batchMap[c.batchId || ""]?.subject;
                    if (subj !== subjectFilter) return false;
                }
                const ts = new Date(c.scheduledFor || c.createdAt || 0);
                if (dateRange[0] && ts < dateRange[0]) return false;
                // dateRange[1] is midnight of the picked end date (date-only picker) -
                // comparing raw meant anything later that same day was wrongly excluded.
                if (dateRange[1]) {
                    const endOfDay = new Date(dateRange[1]);
                    endOfDay.setHours(23, 59, 59, 999);
                    if (ts > endOfDay) return false;
                }
                return true;
            })
            .sort(
                (a: any, b: any) =>
                    new Date(b.scheduledFor || 0).getTime() -
                    new Date(a.scheduledFor || 0).getTime(),
            );
    }, [recordings, subjectFilter, dateRange, batchMap]);

    const visible = filtered.slice(0, visibleCount);

    const filterActions = recordings.length > 0 ? (
        <div className="flex items-center gap-3 flex-wrap w-full sm:w-auto">
            <Select
                placeholder="Subject: All"
                data={subjectOptions}
                value={subjectFilter}
                onChange={(v) => { setSubjectFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                className="w-full sm:w-[150px]"
            />
            <input
                type="date"
                value={dateRange[0] ? dateRange[0].toISOString().slice(0, 10) : ""}
                onChange={(e) => {
                    setDateRange([e.target.value ? new Date(`${e.target.value}T00:00:00`) : null, dateRange[1]]);
                    setVisibleCount(PAGE_SIZE);
                }}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-2.5 text-sm outline-none"
            />
            <input
                type="date"
                value={dateRange[1] ? dateRange[1].toISOString().slice(0, 10) : ""}
                onChange={(e) => {
                    setDateRange([dateRange[0], e.target.value ? new Date(`${e.target.value}T00:00:00`) : null]);
                    setVisibleCount(PAGE_SIZE);
                }}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-2.5 text-sm outline-none"
            />
            <Button
                leftSection={<IconFilter size={14} />}
                color={resolveChartColor("ocean.6")}
                size="sm"
                onClick={() => setVisibleCount(PAGE_SIZE)}
            >
                Apply
            </Button>
        </div>
    ) : undefined;

                                if (error) {
                                    return (
                                        <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                                            <ApiErrorState onRetry={() => mutate()} />
                                        </div>
                                    );
                                }

    return (
        <PageTransition>
            <PageShell>
                <SubNavbar actions={filterActions} />
                <div className="w-full flex-1 p-6">
                    {recordings.length > 0 && (
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                            <StatCard label="Total Recordings" value={recordings.length} icon={<IconVideo size={20} />} />
                            <StatCard label="Added This Week" value={thisWeekCount} icon={<IconCalendar size={20} />} />
                            <StatCard label="Subjects Covered" value={subjectOptions.length} icon={<IconBook size={20} />} />
                            <StatCard
                                label="Most Recent"
                                value={latestRecording?.teacherName || "—"}
                                hint={latestRecording ? new Date(latestRecording.scheduledFor || (latestRecording as any).createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : undefined}
                                icon={<IconTeacher size={20} />}
                            />
                        </div>
                    )}
                    {filtered.length === 0 ? (
                        <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] p-12 rounded-xl text-center items-center justify-center min-h-[400px]">
                            <IconVideo
                                size={48}
                                className="text-[var(--text-muted)] opacity-50 mb-4"
                            />
                            <h3 className="text-xl font-semibold mb-2 text-[var(--text-primary)]">
                                No recordings found
                            </h3>
                            <p className="text-[var(--text-muted)] max-w-md">
                                {recordings.length === 0
                                    ? "Completed session recordings will appear here."
                                    : "No recordings match the selected filters."}
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Vertical lecture-archive list, not a card grid — thumbnail-left rows so a
                                long history reads as a scannable catalog rather than a tile wall. */}
                            <div className="flex flex-col gap-3">
                                {visible.map((c: any) => {
                                    const batch = batchMap[c.batchId || ""];
                                    const accent = accentForSubject(batch?.subject || c.title || "");
                                    const isNew = Date.now() - new Date(c.scheduledFor || c.createdAt || 0).getTime() < 3 * 24 * 60 * 60 * 1000;
                                    return (
                                        <div
                                            key={c.id}
                                            className="flex gap-4 bg-[var(--surface-card)] border border-[var(--border)] hover:border-[#F87B1B]/40 hover:shadow-md transition-all p-3.5 rounded-xl shadow-sm"
                                        >
                                            <button
                                                onClick={() => router.push(`/recordings/${c.id}`)}
                                                className="relative w-32 sm:w-40 h-24 rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                                            >
                                                <RecordingThumb accent={accent} seed={c.id} />
                                                <span
                                                    className="relative flex items-center justify-center rounded-full text-white shadow-lg"
                                                    style={{ width: 34, height: 34, backgroundColor: resolveChartColor(`${accent}.6`) }}
                                                >
                                                    <IconPlayerPlay size={16} />
                                                </span>
                                                <span className="absolute bottom-1.5 right-1.5 text-[10px] font-bold text-white bg-black/80 rounded px-1.5 py-0.5">
                                                    {c.duration || 60} min
                                                </span>
                                            </button>

                                            <div className="flex-1 min-w-0 flex flex-col">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 mb-1">
                                                            <span
                                                                className="text-[10px] font-bold px-1.5 py-0.5 rounded text-white"
                                                                style={{ backgroundColor: resolveChartColor(`${accent}.6`) }}
                                                            >
                                                                {batch?.subject || "General"}
                                                            </span>
                                                            {isNew && (
                                                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">New</span>
                                                            )}
                                                            <span className="text-[11px] text-[var(--text-muted)]">
                                                                {new Date(c.scheduledFor || c.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                                                            </span>
                                                        </div>
                                                        <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug line-clamp-2">
                                                            {c.title}
                                                        </h3>
                                                        {c.teacherName && (
                                                            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{c.teacherName}{batch ? ` · ${batch.name || batch.subject}` : ""}</p>
                                                        )}
                                                    </div>
                                                    <Button
                                                        onClick={() => router.push(`/recordings/${c.id}`)}
                                                        variant="light"
                                                        color={resolveChartColor(`${accent}.6`)}
                                                        size="xs"
                                                        className="shrink-0"
                                                        leftSection={<IconPlayerPlay size={13} />}
                                                    >
                                                        Watch
                                                    </Button>
                                                </div>

                                                <div className="mt-auto pt-2 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                                                    {(c as any).recordingStartedAt && (c as any).endedAt && (
                                                        <span>
                                                            {new Date((c as any).recordingStartedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                            {" – "}
                                                            {new Date((c as any).endedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                        </span>
                                                    )}
                                                    {batch && (
                                                        <span className="flex items-center gap-1">
                                                            <IconUsers size={12} />
                                                            {batch.studentCount ?? 0} enrolled
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {visibleCount < filtered.length && (
                                <div className="flex justify-center mt-6">
                                    <Button
                                        variant="default"
                                        onClick={() => setVisibleCount((v) => v + PAGE_SIZE)}
                                    >
                                        Load {Math.min(PAGE_SIZE, filtered.length - visibleCount)} More Recordings
                                    </Button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </PageShell>
        </PageTransition>
    );
}
