"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { resolveChartColor } from "@/lib/chartColors";
import { Video, Play, UserMultiple1, Filter, RefreshCircle1Clockwise } from "@tailgrids/icons";
const Loader2 = (p: any) => <RefreshCircle1Clockwise {...p} />;
import { apiFetch, getLoginUrl, rewriteAssetUrl, supabase } from "@/lib/portal";
import { PageShell } from "@/components/PageShell";
import { PageTransition } from "@/modules/teacher/components";
import { RecordingThumb } from "@/components/ui/RecordingThumb";

const ACCENT_COLORS = ["ocean", "cyan"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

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
        <div className="flex items-center gap-3 flex-nowrap">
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
            <div className="flex min-h-screen items-center justify-center bg-[#eef6ff] p-6">
                <div className="rounded-[26px] border border-sky-100 bg-white p-8 text-center shadow-sm">
                    <h1 className="text-2xl font-black mb-4">Teacher access required</h1>
                    <p className="text-slate-600 mb-6">
                        Log in to your SRCC account to view session recordings.
                    </p>
                    <a
                        href={getLoginUrl()}
                        className="inline-flex rounded-2xl bg-sky-700 px-8 py-3 font-bold text-white hover:scale-105 transition-all"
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
                <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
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
                            {/* Vertical archive-row list, not a card grid - matches admin/class. */}
                            <div className="flex flex-col gap-3">
                                {visible.map((rec: any) => {
                                    const accent = accentForSubject(rec.subject || rec.batchName);
                                    return (
                                        <div
                                            key={rec.id}
                                            className="flex gap-4 bg-[var(--surface-card)] border border-[var(--border)] hover:border-[#F87B1B]/40 hover:shadow-md transition-all p-3.5 rounded-xl shadow-sm"
                                        >
                                            <button
                                                onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                                className="relative w-32 sm:w-40 h-24 rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                                            >
                                                <RecordingThumb accent={accent} seed={rec.id} />
                                                <span
                                                    className="relative inline-flex items-center justify-center w-9 h-9 rounded-full shadow-lg text-white"
                                                    style={{ backgroundColor: resolveChartColor(`${accent}.6`) }}
                                                >
                                                    <Play size={16} />
                                                </span>
                                                <span className="absolute bottom-1.5 right-1.5 text-[10px] font-bold text-white bg-black/80 rounded px-1.5 py-0.5">
                                                    {rec.duration} min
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
                                                                {rec.subject || rec.batchName}
                                                            </span>
                                                            <span className="text-[11px] text-[var(--text-muted)]">
                                                                {new Date(rec.scheduledFor).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                                                            </span>
                                                        </div>
                                                        <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                                                            {rec.subject ? `${rec.subject} - ${rec.grade}` : rec.batchName}
                                                        </h3>
                                                        <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{rec.batchName}</p>
                                                    </div>
                                                    <Button
                                                        onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                                        variant="light"
                                                        size="xs"
                                                        className="shrink-0"
                                                        leftSection={<Play size={13} />}
                                                    >
                                                        Watch
                                                    </Button>
                                                </div>

                                                <div className="mt-auto pt-2 flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                                                    {rec.recordingStartedAt && rec.endedAt && (
                                                        <span>
                                                            {new Date(rec.recordingStartedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                            {" – "}
                                                            {new Date(rec.endedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                        </span>
                                                    )}
                                                    <span className="flex items-center gap-1">
                                                        <UserMultiple1 size={12} />
                                                        {rec.totalEnrolled ?? rec.attendedCount ?? 0} students
                                                    </span>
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
