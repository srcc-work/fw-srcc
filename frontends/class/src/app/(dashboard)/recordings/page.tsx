"use client";
import React, { useMemo, useState } from "react";
import useSWR from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { useRouter } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { Video as IconVideo, Filter as IconFilter } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import RecordingsArchive, { type ArchiveItem } from "@/components/replayer/RecordingsArchive";
import { ApiErrorState } from "@/components/ApiErrorState";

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

    const archiveItems: ArchiveItem[] = useMemo(
        () =>
            visible.map((c: any) => {
                const batch = batchMap[c.batchId || ""];
                const when = c.scheduledFor || c.createdAt || 0;
                return {
                    id: c.id,
                    title: c.title,
                    subtitle: [batch?.subject, c.teacherName].filter(Boolean).join(" · ") || undefined,
                    date: new Date(when).toISOString(),
                    startAt: c.recordingStartedAt,
                    endAt: c.endedAt,
                    durationMin: c.duration || 60,
                    meta: batch ? `${batch.studentCount ?? 0} enrolled` : undefined,
                    isNew: Date.now() - new Date(when).getTime() < 3 * 24 * 60 * 60 * 1000,
                };
            }),
        [visible, batchMap],
    );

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
                <div className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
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
                            <RecordingsArchive items={archiveItems} onOpen={(item) => router.push(`/recordings/${item.id}`)} />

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
