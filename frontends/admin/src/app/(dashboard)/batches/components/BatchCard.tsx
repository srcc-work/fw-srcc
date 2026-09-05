"use client";
import { ActionIcon, Badge, Button, Progress, Group, Text, Tooltip, Checkbox } from "@mantine/core";
import { IconClock, IconSchool, IconCalendar, IconPencil, IconRestore } from "@tabler/icons-react";
import { Batch } from "../types";
import { shortId } from "@/lib/shortId";

const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"];

function accentForSubject(subject: string | null | undefined): string {
    if (!subject) return ACCENT_COLORS[0];
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash += subject.charCodeAt(i);
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

export function BatchCard({
    batch,
    onEdit,
    selectable,
    selected,
    onToggleSelect,
    onRestore,
    restoring,
}: {
    batch: Batch;
    onEdit?: (batch: Batch) => void;
    selectable?: boolean;
    selected?: boolean;
    onToggleSelect?: (batchId: string) => void;
    onRestore?: (batch: Batch) => void;
    restoring?: boolean;
}) {
    const accent = accentForSubject(batch.subject);
    const isDemo = batch.isDemo ?? !batch.bundleId;
    const avail = batch.availability || {};
    const activeDays = Object.entries(avail)
        .filter(([_, v]: [string, any]) => v.enabled)
        .map(([day, v]: [string, any]) => {
            const slots = v.slots || (v.from && v.to ? [v] : []);
            const slotStr = slots.map((s: any) => `${s.from}–${s.to}`).join(", ");
            return `${day.substring(0, 3)} ${slotStr}`;
        });

    const isFull = batch.studentCount >= batch.maxStudents;
    const capacityPct = batch.maxStudents > 0 ? Math.min(100, (batch.studentCount / batch.maxStudents) * 100) : 0;

    return (
        <div className="group bg-[var(--surface-card)] border border-[var(--border)] hover:border-[var(--text-muted)] p-4 rounded-2xl shadow-sm hover:shadow-md transition-all duration-150 flex gap-3">
            {selectable && (
                <Checkbox
                    checked={!!selected}
                    onChange={() => onToggleSelect?.(batch.id)}
                    mt={2}
                    aria-label={`Select ${batch.name}`}
                />
            )}
            <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                style={{ backgroundColor: `var(--mantine-color-${accent}-light)`, color: `var(--mantine-color-${accent}-6)` }}
            >
                <IconSchool size={17} />
            </div>
            <div className="flex-1 min-w-0">
            <div className="flex justify-between mb-3">
                <div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-base text-[var(--text-primary)]">
                            {batch.name}
                        </p>
                        {isDemo && (
                            <Badge variant="filled" color="grape" size="sm" radius="xl">
                                Demo
                            </Badge>
                        )}
                        {batch.renewedFromBatchId && (
                            <Badge variant="filled" color="teal" size="sm" radius="xl">
                                Renewal{batch.renewedFromBatchName ? ` of "${batch.renewedFromBatchName}"` : ""}
                            </Badge>
                        )}
                        {batch.isDeleted && (
                            <Badge variant="filled" color="red" size="sm" radius="xl">
                                Deleted{batch.deletedAt ? ` · ${new Date(batch.deletedAt).toLocaleDateString()}` : ""}
                            </Badge>
                        )}
                        {batch.isRejected && (
                            <Badge variant="filled" color="red" size="sm" radius="xl">
                                Rejected{batch.rejectedAt ? ` · ${new Date(batch.rejectedAt).toLocaleDateString()}` : ""}
                            </Badge>
                        )}
                        {batch.isCompleted ? (
                            <Badge variant="light" color="gray" size="sm">
                                Completed
                            </Badge>
                        ) : (
                            <Badge variant="dot" color={isFull ? "orange" : "teal"} size="sm">
                                {isFull ? "Full" : "Active"}
                            </Badge>
                        )}
                    </div>
                    <div className="flex gap-2 mt-1">
                        <Badge variant="light" color={accent} size="sm" radius="xl">
                            {batch.subject}
                        </Badge>
                        <Badge variant="light" color="cyan" size="sm" radius="xl">
                            {batch.grade}
                        </Badge>
                    </div>
                    {batch.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-1.5 line-clamp-2">
                            {batch.description}
                        </p>
                    )}
                </div>
                <div className="flex gap-6">
                    <div className="text-center">
                        <div className="flex gap-1 justify-center items-center">
                            <IconSchool size={14} className="text-[var(--text-muted)]" />
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                                {batch.teacherName}
                            </p>
                            {batch.teacherId && (
                                <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace", flexShrink: 0 }}>
                                    {shortId(batch.teacherId)}
                                </Badge>
                            )}
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">Teacher</p>
                    </div>
                    <div className="text-center">
                        {batch.bundleId && batch.monthlyPrice ? (
                            <>
                                <p className="text-lg font-semibold text-[var(--text-primary)]">
                                    ₹{batch.monthlyPrice}
                                </p>
                                <p className="text-xs text-[var(--text-muted)]">/mo</p>
                            </>
                        ) : (
                            <Badge variant="light" color="var(--warning)" size="sm" radius="xl">
                                Free demo
                            </Badge>
                        )}
                    </div>
                    {onEdit && (
                        <Tooltip label="Edit batch" withArrow>
                            <ActionIcon
                                variant="light"
                                color="gray"
                                size="md"
                                onClick={() => onEdit(batch)}
                                aria-label="Edit batch"
                            >
                                <IconPencil size={16} />
                            </ActionIcon>
                        </Tooltip>
                    )}
                    {onRestore && (
                        <Button
                            size="xs"
                            color="teal"
                            variant="light"
                            leftSection={<IconRestore size={14} />}
                            loading={restoring}
                            onClick={() => onRestore(batch)}
                        >
                            Restore
                        </Button>
                    )}
                </div>
            </div>

            <div className="flex flex-col gap-1.5 mb-3">
                {batch.startDate && (
                    <div className="flex items-center gap-2">
                        <IconCalendar size={14} className="text-[var(--text-muted)]" />
                        <p className="text-xs text-[var(--text-muted)]">
                            Starts {new Date(batch.startDate).toLocaleDateString()}
                        </p>
                    </div>
                )}
                {activeDays.length > 0 && (
                    <div className="flex items-center gap-2">
                        <IconClock size={14} className="text-[var(--text-muted)]" />
                        <p className="text-xs text-[var(--text-muted)]">
                            {activeDays.join(" · ")}
                        </p>
                    </div>
                )}
                {batch.preferredTimeSlots && batch.preferredTimeSlots.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                        <IconClock size={14} className="text-[var(--text-muted)]" />
                        <p className="text-xs text-[var(--text-muted)]">Purchaser{batch.preferredTimeSlots.length > 1 ? "s" : ""} prefer:</p>
                        {batch.preferredTimeSlots.map((slot) => (
                            <Badge key={slot} variant="light" color="ocean" size="xs" radius="xl">
                                {slot}
                            </Badge>
                        ))}
                    </div>
                )}
            </div>

            <div className="mb-3">
                <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">Capacity</Text>
                    <Text size="xs" fw={600} c={isFull ? "orange" : undefined}>
                        {batch.studentCount}/{batch.maxStudents}
                    </Text>
                </Group>
                <Progress value={capacityPct} color={isFull ? "orange" : accent} size="sm" radius="xl" />
            </div>

            {batch.students && batch.students.length > 0 && (
                <div className="mt-3">
                    <p className="text-xs font-semibold uppercase text-[var(--text-muted)] mb-2">
                        Students ({batch.students.length})
                    </p>
                    <div className="flex gap-2 flex-wrap">
                        {batch.students.map((s) => (
                            <div
                                key={s.id}
                                className="flex items-center gap-2 px-3 py-1 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-900/50"
                            >
                                <div className="w-5 h-5 rounded-full bg-blue-200 dark:bg-blue-800 text-blue-800 dark:text-blue-200 flex items-center justify-center font-bold text-[10px]">
                                    {(s.name || s.email || "?")[0].toUpperCase()}
                                </div>
                                <p className="text-xs text-[var(--text-primary)]">
                                    {s.name || s.email}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            </div>
        </div>
    );
}
