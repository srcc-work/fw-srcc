"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Button,
    Text,
    Group,
    Badge,
    Avatar,
    Modal,
    Stack,
    Divider,
    ThemeIcon,
} from "@mantine/core";
import { IconCalendar, IconUsers, IconCalendarTime } from "@tabler/icons-react";
import type { BatchLiveState } from "@/lib/batchLiveState";

// Deterministic (not Math.random — SSR-unsafe) subject accent color, so the
// same subject always gets the same color across renders/reloads.
const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) {
        hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    }
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

// Only solo/duo/squad are real batchSizePreference values (schema.ts) — a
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
    return `${dayNames} · ${slot.from}–${slot.to}`;
}

export interface BatchCardBatch {
    id: string;
    grade: string;
    subject: string;
    name: string;
    description?: string | null;
    bundleId?: string | null;
    isDemo?: boolean;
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
    const isImminent = live?.state === "live" || live?.state === "soon";
    const students = batch.students || [];

    // No badge on completed batches — the Completed chip below covers it, and a
    // stale "Tomorrow"/"Ongoing" next to it would be contradictory.
    const badge = batch.isCompleted
        ? null
        : live?.state === "live"
          ? { label: "Ongoing", color: "teal" }
          : live?.state === "soon"
            ? { label: `Starts in ${live.minutesUntil}m`, color: "orange" }
            : live?.state === "later-today"
              ? { label: "Later today", color: "gray" }
              : live?.state === "tomorrow"
                ? { label: "Tomorrow", color: "gray" }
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
                    background: isImminent
                        ? `var(--mantine-color-${accent}-9)`
                        : `var(--mantine-color-${accent}-0)`,
                    border: isImminent
                        ? "none"
                        : `1px solid var(--mantine-color-${accent}-2)`,
                }}
            >
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <Text
                            fw={700}
                            size="md"
                            style={{ color: isImminent ? "white" : "var(--text-primary)" }}
                        >
                            {batch.grade} {batch.subject}
                        </Text>
                        <Text
                            size="xs"
                            style={{
                                color: isImminent
                                    ? "rgba(255,255,255,0.75)"
                                    : "var(--text-muted)",
                            }}
                        >
                            {batch.name}
                        </Text>
                    </div>
                    <Group gap={4} wrap="nowrap" className="shrink-0">
                        {(batch.isDemo ?? !batch.bundleId) && (
                            <Badge color="grape" variant={isImminent ? "white" : "filled"} size="sm" radius="xl">
                                Demo
                            </Badge>
                        )}
                        {batch.isCompleted && (
                            <Badge color="gray" variant={isImminent ? "white" : "light"} size="sm" radius="xl">
                                Completed
                            </Badge>
                        )}
                        {badge && (
                            <Badge color={badge.color} variant="filled" size="sm" radius="xl">
                                {badge.label}
                            </Badge>
                        )}
                    </Group>
                </div>

                <Group gap={6} wrap="nowrap">
                    <IconCalendar
                        size={14}
                        style={{
                            opacity: 0.7,
                            flexShrink: 0,
                            color: isImminent ? "white" : "var(--text-muted)",
                        }}
                    />
                    <Text
                        size="xs"
                        lineClamp={1}
                        style={{
                            color: isImminent ? "rgba(255,255,255,0.85)" : "var(--text-muted)",
                        }}
                    >
                        {scheduleSummary(batch.availability)}
                    </Text>
                </Group>

                <Group justify="space-between" align="flex-end" mt="auto">
                    <Group gap={0}>
                        {students.slice(0, 3).map((s, i) => (
                            <Avatar
                                key={s.id}
                                size="sm"
                                radius="xl"
                                // color must stay the accent even on imminent (dark) cards —
                                // color="white" + variant="white" rendered a white initial on
                                // a white circle, i.e. invisible "missing" avatars.
                                color={accent}
                                variant={isImminent ? "white" : "light"}
                                style={{
                                    marginLeft: i === 0 ? 0 : -8,
                                    border: `2px solid ${isImminent ? `var(--mantine-color-${accent}-9)` : "var(--surface-card)"}`,
                                }}
                            >
                                {(s.name || s.email || "?")[0].toUpperCase()}
                            </Avatar>
                        ))}
                        {students.length > 3 && (
                            <Avatar
                                size="sm"
                                radius="xl"
                                color="gray"
                                variant="filled"
                                style={{ marginLeft: -8 }}
                            >
                                +{students.length - 3}
                            </Avatar>
                        )}
                    </Group>
                    <Stack gap={0} align="flex-end">
                        <Text
                            size="xs"
                            fw={700}
                            style={{ color: isImminent ? "white" : "var(--text-primary)" }}
                        >
                            {sizeLabel(batch.maxStudents || students.length)}
                        </Text>
                        <Text
                            size="xs"
                            style={{
                                color: isImminent
                                    ? "rgba(255,255,255,0.75)"
                                    : "var(--text-muted)",
                            }}
                        >
                            {students.length} enrolled
                        </Text>
                    </Stack>
                </Group>
            </div>

            <Modal
                opened={detailsOpen}
                onClose={() => setDetailsOpen(false)}
                title={
                    <Text fw={700}>
                        {batch.grade} {batch.subject} - {batch.name}
                    </Text>
                }
                size="lg"
                centered
            >
                <Stack gap="md">
                    <Group gap="sm">
                        <Badge variant="light" color="cyan">
                            {batch.grade}
                        </Badge>
                        <Badge variant="light" color={accent}>
                            {batch.subject}
                        </Badge>
                        <Badge variant="light" color="gray">
                            {sizeLabel(batch.maxStudents || students.length)}
                        </Badge>
                        {(batch.isDemo ?? !batch.bundleId) && (
                            <Badge variant="filled" color="grape">
                                Demo
                            </Badge>
                        )}
                        {batch.isCompleted && (
                            <Badge variant="light" color="gray">
                                Completed
                            </Badge>
                        )}
                        {batch.teacherPaymentRate ? (
                            <Badge variant="light" color="teal">
                                You earn ₹{batch.teacherPaymentRate}/mo
                            </Badge>
                        ) : null}
                    </Group>

                    {batch.description && (
                        <Text size="sm" c="dimmed">
                            {batch.description}
                        </Text>
                    )}

                    <Divider label="Weekly schedule" labelPosition="left" />
                    {activeDayEntries(batch.availability).length === 0 ? (
                        <Text size="sm" c="dimmed">
                            Flexible timing
                        </Text>
                    ) : (
                        <Stack gap={6}>
                            {activeDayEntries(batch.availability).map(([day, v]: [string, any]) => {
                                const slots = v.slots || (v.from && v.to ? [v] : []);
                                return (
                                    <Group key={day} gap="xs" wrap="nowrap">
                                        <Text size="xs" fw={600} w={45} c="dimmed">
                                            {day.substring(0, 3).toUpperCase()}
                                        </Text>
                                        <Group gap={4}>
                                            {slots.map((s: any, i: number) => (
                                                <Badge
                                                    key={i}
                                                    variant="light"
                                                    color="gray"
                                                    size="sm"
                                                    style={{ textTransform: "none" }}
                                                >
                                                    <Group gap={4} wrap="nowrap">
                                                        <IconCalendarTime size={12} />
                                                        {s.from} - {s.to}
                                                    </Group>
                                                </Badge>
                                            ))}
                                        </Group>
                                    </Group>
                                );
                            })}
                        </Stack>
                    )}
                    <Button
                        size="xs"
                        variant="outline"
                        leftSection={<IconCalendar size={14} />}
                        onClick={() => router.push(`/schedule?batchId=${batch.id}`)}
                    >
                        View on full schedule
                    </Button>

                    <Divider label={`Enrolled students (${students.length})`} labelPosition="left" />
                    {students.length === 0 ? (
                        <Group gap="xs" c="dimmed">
                            <ThemeIcon variant="light" color="gray" size="sm" radius="xl">
                                <IconUsers size={12} />
                            </ThemeIcon>
                            <Text size="sm">No students enrolled yet.</Text>
                        </Group>
                    ) : (
                        <Stack gap="xs">
                            {students.map((s) => (
                                <Group key={s.id} justify="space-between" wrap="nowrap">
                                    <Group gap="sm" wrap="nowrap">
                                        <Avatar size="sm" radius="xl" color={accent}>
                                            {(s.name || s.email || "?")[0].toUpperCase()}
                                        </Avatar>
                                        <div style={{ minWidth: 0 }}>
                                            <Text size="sm" fw={600} lineClamp={1}>
                                                {s.name || "Unknown Student"}
                                            </Text>
                                            <Text size="xs" c="dimmed" lineClamp={1}>
                                                {s.email}
                                            </Text>
                                        </div>
                                    </Group>
                                    <Group gap={6} wrap="nowrap">
                                        <Button
                                            size="xs"
                                            variant="light"
                                            color={accent}
                                            onClick={() => onSelectStudent(s)}
                                        >
                                            Profile
                                        </Button>
                                        <Button
                                            size="xs"
                                            variant="filled"
                                            color={accent}
                                            loading={startingDm === s.id}
                                            onClick={() => onMessageStudent(s.id)}
                                        >
                                            Message
                                        </Button>
                                    </Group>
                                </Group>
                            ))}
                        </Stack>
                    )}
                </Stack>
            </Modal>
        </>
    );
}
