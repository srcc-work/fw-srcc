"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Loader, Badge, Button, ThemeIcon, Select, Group, Text } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { IconVideo, IconPlayerPlay, IconUsers, IconFilter, IconLoader2 } from "@tabler/icons-react";
const Loader2 = (p: any) => <IconLoader2 {...p} />;
import { apiFetch, getLoginUrl, rewriteAssetUrl, supabase } from "@/lib/portal";
import { PageShell } from "@/components/PageShell";
import { PageTransition } from "@/modules/teacher/components";
import { RecordingThumb } from "@/components/ui/RecordingThumb";

const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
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
            // dateRange[1] is midnight of the picked end date (date-only picker) —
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
        <Group gap="sm" wrap="nowrap">
            <Select
                placeholder="Subject: All"
                data={subjectOptions}
                value={subjectFilter}
                onChange={(v) => { setSubjectFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                w={150}
            />
            <Select
                placeholder="Batch: All"
                data={batchOptions}
                value={batchFilter}
                onChange={(v) => { setBatchFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                w={150}
            />
            <DatePickerInput
                type="range"
                placeholder="Date range"
                value={dateRange}
                onChange={(v: any) => { setDateRange(v as [Date | null, Date | null]); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                w={200}
            />
            <Button
                leftSection={<IconFilter size={14} />}
                color="ocean"
                size="sm"
                onClick={() => setVisibleCount(PAGE_SIZE)}
            >
                Apply
            </Button>
        </Group>
    ) : undefined;

    if (authLoading || (isLoading && session)) {
        return (
            <PageShell title="Recordings" icon={<IconVideo size={20} />}>
                <div className="flex h-full items-center justify-center">
                    <Loader2 className="animate-spin text-sky-600" size={44} />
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
                        Log in to your Flextudy account to view session recordings.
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
            <PageShell title="Recordings" icon={<IconVideo size={20} />} actions={filterActions}>
                <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                    {filtered.length === 0 ? (
                        <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] p-12 rounded-xl text-center items-center justify-center min-h-[400px]">
                            <IconVideo size={48} className="text-[var(--text-muted)] opacity-50 mb-4" />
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
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                {visible.map((rec: any) => {
                                    const accent = accentForSubject(rec.subject || rec.batchName);
                                    return (
                                        <div
                                            key={rec.id}
                                            className="flex flex-col bg-[var(--surface-card)] border-[var(--border)] border hover:shadow-md transition-shadow p-4 rounded-xl shadow-sm h-full"
                                        >
                                            <button
                                                onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                                className="relative h-28 rounded-lg mb-3 overflow-hidden flex items-center justify-center"
                                            >
                                                <RecordingThumb accent={accent} seed={rec.id} />
                                                <ThemeIcon
                                                    radius="xl"
                                                    size={40}
                                                    color={accent}
                                                    variant="filled"
                                                    style={{ position: "relative" }}
                                                    className="shadow-lg"
                                                >
                                                    <IconPlayerPlay size={18} />
                                                </ThemeIcon>
                                                <Badge
                                                    size="xs"
                                                    color="dark"
                                                    variant="filled"
                                                    style={{ position: "absolute", top: 6, right: 6, opacity: 0.85 }}
                                                >
                                                    {rec.duration} min
                                                </Badge>
                                            </button>

                                            <h3 className="text-sm font-bold mb-1 text-[var(--text-primary)] leading-tight">
                                                {rec.subject ? `${rec.subject} - ${rec.grade}` : rec.batchName}
                                            </h3>
                                            <Text size="xs" c="dimmed" mb={6}>{rec.batchName}</Text>

                                            <Text size="xs" c="dimmed" mb={2}>
                                                {new Date(rec.scheduledFor).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                                            </Text>

                                            {rec.recordingStartedAt && rec.endedAt && (
                                                <Text size="xs" c="dimmed" mb={6}>
                                                    {new Date(rec.recordingStartedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                    {" – "}
                                                    {new Date(rec.endedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                </Text>
                                            )}

                                            <Group gap={6} mb="sm">
                                                <IconUsers size={12} className="text-[var(--text-muted)]" />
                                                <Text size="xs" c="dimmed">{rec.totalEnrolled ?? rec.attendedCount ?? 0} students</Text>
                                            </Group>

                                            <Button
                                                onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                                variant="light"
                                                color={accent}
                                                fullWidth
                                                radius="md"
                                                size="xs"
                                                mt="auto"
                                                leftSection={<IconPlayerPlay size={14} />}
                                            >
                                                Watch Recording
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>

                            {visibleCount < filtered.length && (
                                <div className="flex justify-center mt-8">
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
