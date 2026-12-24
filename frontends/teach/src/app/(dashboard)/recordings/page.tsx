"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { Video, Filter, RefreshCircle1Clockwise } from "@tailgrids/icons";
const Loader2 = (p: any) => <RefreshCircle1Clockwise {...p} />;
import { apiFetch, getLoginUrl, rewriteAssetUrl, supabase } from "@/lib/portal";
import { PageShell } from "@/components/PageShell";
import RecordingsArchive from "@/components/replayer/RecordingsArchive";
import { PageTransition } from "@/modules/teacher/components";

const PAGE_SIZE = 12;

export default function RecordingsPortal() {
    const router = useRouter();
    const [session, setSession] = useState<any>(null);
    const [authLoading, setAuthLoading] = useState(true);

    useEffect(() => {
        async function boot() {
            const { data: { session } } = await supabase.getSession();
            setSession(session);
            setAuthLoading(false);
        }
        boot();
        const { data: { subscription } } = supabase.onAuthStateChange((_event, currentSession) => {
            setSession(currentSession);
        });
        return () => subscription.unsubscribe();
    }, []);

    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [batchFilter, setBatchFilter] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    const { data: recordings = [], isLoading } = useSWR(
        session ? ["/teacher/recordings", session.access_token] : null,
        async ([_, token]) => {
            const data = await apiFetch("/teacher/recordings", token);
            if (!data.success) throw new Error(data.error || "Failed to fetch recordings");
            return data.recordings.map((c: any) => ({
                ...c,
                recordingUrl: rewriteAssetUrl(c.recordingUrl),
            }));
        },
    );

    const subjectOptions = useMemo(
        () => Array.from(new Set(recordings.map((r: any) => r.subject).filter(Boolean))) as string[],
        [recordings],
    );
    const batchOptions = useMemo(
        () => Array.from(new Set(recordings.map((r: any) => r.batchName).filter(Boolean))) as string[],
        [recordings],
    );

    const filtered = useMemo(() => {
        return recordings.filter((r: any) => {
            if (subjectFilter && r.subject !== subjectFilter) return false;
            if (batchFilter && r.batchName !== batchFilter) return false;
            if (dateRange[0] && new Date(r.scheduledFor) < dateRange[0]) return false;
            // dateRange[1] is midnight of the picked end date (date-only picker) -
            // comparing raw meant any recording later that same day was wrongly
            // excluded. Extend to the end of that day.
            if (dateRange[1]) {
                const endOfDay = new Date(dateRange[1]);
                endOfDay.setHours(23, 59, 59, 999);
                if (new Date(r.scheduledFor) > endOfDay) return false;
            }
            return true;
        });
    }, [recordings, subjectFilter, batchFilter, dateRange]);

    const visible = filtered.slice(0, visibleCount);

    const filterActions = recordings.length > 0 ? (
        <div className="flex items-center gap-3 flex-wrap">
            <Select
                placeholder="Subject: All"
                data={subjectOptions}
                value={subjectFilter}
                onChange={(v) => { setSubjectFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                style={{ width: 150 }}
            />
            <Select
                placeholder="Batch: All"
                data={batchOptions}
                value={batchFilter}
                onChange={(v) => { setBatchFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                style={{ width: 150 }}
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
                leftSection={<Filter size={14} />}
                size="sm"
                onClick={() => setVisibleCount(PAGE_SIZE)}
            >
                Apply
            </Button>
        </div>
    ) : undefined;

    if (authLoading || (isLoading && session)) {
        return (
            <PageShell title="Recordings" icon={<Video size={20} />}>
                <div className="flex h-full items-center justify-center">
                    <Loader2 className="animate-spin text-[#11224E]" size={44} />
                </div>
            </PageShell>
        );
    }

    if (!session) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#f8fafc] p-6">
                <div className="rounded-[26px] border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-700">
                    <h1 className="text-2xl font-black mb-4">Teacher access required</h1>
                    <p className="text-slate-600 mb-6">
                        Log in to your SRCC account to view session recordings.
                    </p>
                    <a
                        href={getLoginUrl()}
                        className="inline-flex rounded-2xl bg-[#E06A0F] px-8 py-3 font-bold text-white hover:scale-105 transition-all"
                    >
                        Go to Login
                    </a>
                </div>
            </div>
        );
    }

    return (
        <PageTransition>
            <PageShell title="Recordings" icon={<Video size={20} />} actions={filterActions}>
                <div className="flex-1 p-6 w-full max-w-[1280px] mx-auto">
                    {filtered.length === 0 ? (
                        <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] p-12 rounded-xl text-center items-center justify-center min-h-[400px]">
                            <Video size={48} className="text-[var(--text-muted)] opacity-50 mb-4" />
                            <h3 className="text-xl font-semibold mb-2 text-[var(--text-primary)]">
                                No recordings found
                            </h3>
                            <p className="text-[var(--text-muted)] max-w-md">
                                {recordings.length === 0
                                    ? "No class recording videos are available at this time."
                                    : "No recordings match the selected filters."}
                            </p>
                        </div>
                    ) : (
                        <>
                            <RecordingsArchive
                                items={visible.map((rec: any) => ({
                                    id: rec.classId || rec.id,
                                    title: rec.subject ? `${rec.subject} - ${rec.grade}` : rec.batchName,
                                    subtitle: rec.batchName,
                                    date: new Date(rec.scheduledFor).toISOString(),
                                    startAt: rec.recordingStartedAt,
                                    endAt: rec.endedAt,
                                    durationMin: rec.duration,
                                    meta: (() => { const n = rec.totalEnrolled ?? rec.attendedCount ?? 0; return `${n} student${n === 1 ? "" : "s"}`; })(),
                                }))}
                                onOpen={(item) => router.push(`/recordings/${item.id}`)}
                            />
                            
                            {visibleCount < filtered.length && (
                                <div className="flex justify-center mt-6">
                                    <Button
                                        variant="default"
                                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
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
