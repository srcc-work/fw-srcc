"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Loader, Badge, Button, ThemeIcon, Select, Group, Text, Avatar, ActionIcon } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import { IconVideo, IconPlayerPlay, IconUsers, IconFilter, IconTrash } from "@tabler/icons-react";
import { apiFetch, rewriteAssetUrl } from "@/lib/portal";
import { PageShell } from "@/components/PageShell";
import { useAdmin } from "@/modules/admin/AdminContext";
import { RecordingThumb } from "@/components/ui/RecordingThumb";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { shortId } from "@/lib/shortId";

const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

const PAGE_SIZE = 12;

export default function AdminRecordingsPage() {
    const router = useRouter();
    // Was calling supabase.getSession() directly instead of the
    // AdminContext session every other admin page uses - that raw session
    // skips the activate-portal/admin-verification flow AdminProvider does
    // before a page is allowed to render, so this loader could spin forever
    // if the raw Supabase session existed but wasn't actually admin-activated yet.
    const { session } = useAdmin();

    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [teacherFilter, setTeacherFilter] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    const { data: recordings = [], isLoading, mutate: mutateRecordings } = useSWR(
        session ? ["/teacher/recordings", session.access_token] : null,
        async ([_, token]) => {
            const data = await apiFetch("/teacher/recordings", token);
            if (!data.success)
                throw new Error(data.error || "Failed to fetch recordings");
            return data.recordings.map((c: any) => ({
                ...c,
                recordingUrl: rewriteAssetUrl(c.recordingUrl),
            }));
        },
    );

    const [deleteTarget, setDeleteTarget] = useState<{ classId: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleDeleteRecording = async () => {
        if (!deleteTarget || !session) return;
        setDeleting(true);
        try {
            await apiFetch(`/admin/recordings/${deleteTarget.classId}`, session.access_token, { method: "DELETE" });
            notifications.show({ title: "Recording deleted", message: "Recording assets have been removed.", color: "green" });
            mutateRecordings((current: any[] = []) => current.filter((r) => (r.classId || r.id) !== deleteTarget.classId), false);
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
            setDeleteTarget(null);
        }
    };

    const subjectOptions = useMemo(
        () => Array.from(new Set(recordings.map((r: any) => r.subject).filter(Boolean))) as string[],
        [recordings],
    );
    const teacherOptions = useMemo(
        () => Array.from(new Set(recordings.map((r: any) => r.teacherName).filter(Boolean))) as string[],
        [recordings],
    );

    const filtered = useMemo(() => {
        return recordings.filter((r: any) => {
            if (subjectFilter && r.subject !== subjectFilter) return false;
            if (teacherFilter && r.teacherName !== teacherFilter) return false;
            if (dateRange[0] && new Date(r.scheduledFor) < dateRange[0]) return false;
            // dateRange[1] is midnight of the picked end date (date-only picker) —
            // comparing raw meant any recording later that same day (essentially
            // all of them) was wrongly excluded. Extend to the end of that day.
            if (dateRange[1]) {
                const endOfDay = new Date(dateRange[1]);
                endOfDay.setHours(23, 59, 59, 999);
                if (new Date(r.scheduledFor) > endOfDay) return false;
            }
            return true;
        });
    }, [recordings, subjectFilter, teacherFilter, dateRange]);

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
                placeholder="Teacher: All"
                data={teacherOptions}
                value={teacherFilter}
                onChange={(v) => { setTeacherFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                w={150}
            />
            <DatePickerInput
                type="range"
                placeholder="Date range"
                value={dateRange}
                onChange={(v) => { setDateRange(v as [Date | null, Date | null]); setVisibleCount(PAGE_SIZE); }}
                clearable
                size="sm"
                w={200}
            />
            <Button
                leftSection={<IconFilter size={14} />}
                color="var(--primary)"
                size="sm"
                onClick={() => setVisibleCount(PAGE_SIZE)}
            >
                Apply
            </Button>
        </Group>
    ) : undefined;

    if (isLoading || !session) {
        return (
            <PageShell
                title="Platform Recordings"
                icon={<IconVideo size={20} />}
            >
                <div className="flex justify-center items-center min-h-[400px]">
                    <Loader color="blue" />
                </div>
            </PageShell>
        );
    }

    return (
        <PageShell title="Recordings" icon={<IconVideo size={20} />} actions={filterActions}>
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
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
                                        <div className="relative h-28 rounded-lg mb-3 overflow-hidden">
                                            <button
                                                onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                                className="absolute inset-0 flex items-center justify-center"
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
                                            </button>

                                            <Badge
                                                size="xs"
                                                color="dark"
                                                variant="filled"
                                                style={{ position: "absolute", top: 6, right: 6, opacity: 0.85 }}
                                            >
                                                {rec.duration} min
                                            </Badge>

                                            <ActionIcon
                                                size="sm"
                                                radius="xl"
                                                color="red"
                                                variant="filled"
                                                style={{ position: "absolute", top: 6, left: 6, opacity: 0.9 }}
                                                onClick={() => setDeleteTarget({ classId: rec.classId || rec.id })}
                                                title="Delete recording"
                                            >
                                                <IconTrash size={12} />
                                            </ActionIcon>
                                        </div>

                                        <h3 className="text-sm font-bold mb-1 text-[var(--text-primary)] leading-tight">
                                            {rec.subject ? `${rec.subject} - ${rec.grade}` : rec.batchName}
                                        </h3>
                                        <Text size="xs" c="dimmed" mb={6}>{rec.batchName}</Text>

                                        <Group gap={6} mb={6}>
                                            <Avatar size={18} radius="xl" color={accent}>
                                                {rec.teacherName?.[0]?.toUpperCase()}
                                            </Avatar>
                                            <Text size="xs" c="dimmed">{rec.teacherName}</Text>
                                            {rec.teacherId && (
                                                <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace" }}>
                                                    {shortId(rec.teacherId)}
                                                </Badge>
                                            )}
                                        </Group>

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

            <ConfirmModal
                opened={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDeleteRecording}
                loading={deleting}
                danger
                title="Delete this recording?"
                message="This permanently removes the video/audio assets from storage and cannot be undone. Chat and whiteboard history are kept."
                confirmLabel="Delete Recording"
            />
        </PageShell>
    );
}
