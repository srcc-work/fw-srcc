"use client";
import React, { useMemo, useState } from "react";
import useSWR from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { useRouter } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { IconVideo, IconPlayerPlay, IconUsers, IconFilter } from "@tabler/icons-react";
import { Text, Badge, ThemeIcon, Select, Group, Button, Avatar } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { PageShell } from "@/components/PageShell";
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

    const filtered = useMemo(() => {
        return recordings
            .filter((c: any) => {
                if (subjectFilter) {
                    const subj = batchMap[c.batchId || ""]?.subject;
                    if (subj !== subjectFilter) return false;
                }
                const ts = new Date(c.scheduledFor || c.createdAt || 0);
                if (dateRange[0] && ts < dateRange[0]) return false;
                // dateRange[1] is midnight of the picked end date (date-only picker) —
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
        <Group gap="sm" className="w-full sm:w-auto">
            <Select
                placeholder="Subject: All"
                data={subjectOptions}
                value={subjectFilter}
                onChange={(v) => { setSubjectFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                className="w-full sm:w-[150px]"
            />
            <DatePickerInput
                type="range"
                placeholder="Date range"
                value={dateRange}
                onChange={(v: any) => { setDateRange(v as [Date | null, Date | null]); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                className="w-full sm:w-[200px]"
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

                                if (error) {
                                    return (
                                        <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                                            <ApiErrorState onRetry={() => mutate()} />
                                        </div>
                                    );
                                }

    return (
        <PageTransition>
            <PageShell title="Recordings" icon={<IconVideo size={20} />} actions={filterActions}>
                <div className="w-full flex-1 p-6">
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
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                {visible.map((c: any) => {
                                    const batch = batchMap[c.batchId || ""];
                                    const accent = accentForSubject(batch?.subject || c.title || "");
                                    return (
                                        <div
                                            key={c.id}
                                            className="flex flex-col bg-[var(--surface-card)] border-[var(--border)] border hover:shadow-md transition-shadow p-4 rounded-xl shadow-sm h-full"
                                        >
                                            <button
                                                onClick={() => router.push(`/recordings/${c.id}`)}
                                                className="relative h-28 rounded-lg mb-3 overflow-hidden flex items-center justify-center"
                                            >
                                                <RecordingThumb accent={accent} seed={c.id} />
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
                                                    {c.duration || 60} min
                                                </Badge>
                                            </button>

                                            <h3 className="text-sm font-bold mb-1 text-[var(--text-primary)] leading-tight">
                                                {batch ? `${batch.subject} - Grade ${batch.grade}` : c.title}
                                            </h3>
                                            <Text size="xs" c="dimmed" mb={6} lineClamp={1}>{c.title}</Text>

                                            {c.teacherName && (
                                                <Group gap={6} mb={6}>
                                                    <Avatar size={18} radius="xl" color={accent}>
                                                        {c.teacherName[0]?.toUpperCase()}
                                                    </Avatar>
                                                    <Text size="xs" c="dimmed">{c.teacherName}</Text>
                                                </Group>
                                            )}

                                            <Text size="xs" c="dimmed" mb={2}>
                                                {new Date(c.scheduledFor || c.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                                            </Text>

                                            {(c as any).recordingStartedAt && (c as any).endedAt && (
                                                <Text size="xs" c="dimmed" mb={6}>
                                                    {new Date((c as any).recordingStartedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                    {" – "}
                                                    {new Date((c as any).endedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                </Text>
                                            )}

                                            {batch && (
                                                <Group gap={6} mb="sm">
                                                    <IconUsers size={12} className="text-[var(--text-muted)]" />
                                                    <Text size="xs" c="dimmed">{batch.studentCount ?? 0} students</Text>
                                                </Group>
                                            )}

                                            <Button
                                                onClick={() => router.push(`/recordings/${c.id}`)}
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
