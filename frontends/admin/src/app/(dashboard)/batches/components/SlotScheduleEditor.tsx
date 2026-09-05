"use client";
import { ActionIcon, Badge, Button, Group, Paper, Select, Stack, Text, Tooltip, useMantineColorScheme } from "@mantine/core";
import { IconAlertTriangle, IconCircleCheck, IconClock, IconPlus, IconTrash } from "@tabler/icons-react";
import { colors, radii } from "@/theme/tokens";
import { TeacherDirectoryEntry } from "../types";
import { shortId } from "@/lib/shortId";

// One concrete weekly slot the batch will hold a class in. Subject/day come
// from the bundle's per-subject schedule (or the batch's stored availability
// when editing) and stay fixed; from/to are editable — the admin can shift
// timings without touching the subject/day pairing. `id` is a stable
// identity independent of from/to so teacher assignments and edits don't
// get scrambled when a time is changed.
export interface ScheduleSlotDef {
    id: string;
    subject: string;
    day: string;
    from: string;
    to: string;
}

const DAY_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAY_OPTIONS = DAY_ORDER.map((d) => ({ value: d, label: d.charAt(0).toUpperCase() + d.slice(1) }));

let slotIdCounter = 0;
// A blank manually-added slot — day/subject/time all start at sane defaults
// and are immediately editable, for bundles with no schedule template (or
// admins who just want one extra slot beyond the template).
export function makeManualSlot(subjectOptions: string[]): ScheduleSlotDef {
    slotIdCounter += 1;
    return {
        id: `manual::${Date.now()}::${slotIdCounter}`,
        subject: subjectOptions[0] || "",
        day: "monday",
        from: "09:00",
        to: "10:00",
    };
}

function slotSort(a: ScheduleSlotDef, b: ScheduleSlotDef) {
    const d = DAY_ORDER.indexOf(a.day.toLowerCase()) - DAY_ORDER.indexOf(b.day.toLowerCase());
    if (d !== 0) return d;
    return a.from.localeCompare(b.from) || a.subject.localeCompare(b.subject);
}

// Flatten a bundle's per-subject weekly schedule (Record<subject, Record<day,
// {enabled, slots}>>) into a flat slot list, with stable per-slot ids.
export function slotsFromSubjectSchedule(
    subjectSchedule: Record<string, Record<string, any>> | null | undefined,
): ScheduleSlotDef[] {
    const out: ScheduleSlotDef[] = [];
    for (const [subject, dayMap] of Object.entries(subjectSchedule || {})) {
        for (const [day, val] of Object.entries(dayMap || {})) {
            if (!val?.enabled) continue;
            const slots = val.slots || (val.from && val.to ? [{ from: val.from, to: val.to }] : []);
            slots.forEach((s: any, i: number) => {
                if (!s?.from || !s?.to) return;
                out.push({ id: `${subject}::${day}::${i}`, subject, day, from: s.from, to: s.to });
            });
        }
    }
    return out.sort(slotSort);
}

// Flatten a batch's stored merged availability (Record<day, {enabled, slots:
// [{from,to,subject?,teacherId?}]}>) into a slot list + its teacher assignments.
export function slotsFromAvailability(
    availability: Record<string, any> | null | undefined,
    fallbackSubject: string,
): { slots: ScheduleSlotDef[]; teachers: Record<string, string> } {
    const slots: ScheduleSlotDef[] = [];
    const teachers: Record<string, string> = {};
    for (const [day, val] of Object.entries(availability || {})) {
        if (!val?.enabled) continue;
        const daySlots = val.slots || (val.from && val.to ? [{ from: val.from, to: val.to }] : []);
        daySlots.forEach((s: any, i: number) => {
            if (!s?.from || !s?.to) return;
            const subject = s.subject || fallbackSubject;
            const id = `${subject}::${day}::${i}`;
            slots.push({ id, subject, day, from: s.from, to: s.to });
            if (s.teacherId) teachers[id] = s.teacherId;
        });
    }
    return { slots: slots.sort(slotSort), teachers };
}

// Merged availability shape the backend stores/generates from:
// Record<day, {enabled, slots: [{from, to, subject, teacherId}]}>.
export function buildAvailabilityFromSlots(
    slots: ScheduleSlotDef[],
    slotTeachers: Record<string, string>,
): Record<string, any> {
    const merged: Record<string, any> = {};
    for (const s of slots) {
        if (!merged[s.day]) merged[s.day] = { enabled: true, slots: [] };
        merged[s.day].slots.push({
            from: s.from,
            to: s.to,
            subject: s.subject,
            ...(slotTeachers[s.id] ? { teacherId: slotTeachers[s.id] } : {}),
        });
    }
    return merged;
}

// Per-subject shape approveBatch expects: Record<subject, Record<day, {enabled, slots}>>.
export function buildSubjectScheduleFromSlots(
    slots: ScheduleSlotDef[],
    slotTeachers: Record<string, string>,
): Record<string, Record<string, any>> {
    const out: Record<string, Record<string, any>> = {};
    for (const s of slots) {
        if (!out[s.subject]) out[s.subject] = {};
        if (!out[s.subject][s.day]) out[s.subject][s.day] = { enabled: true, slots: [] };
        out[s.subject][s.day].slots.push({
            from: s.from,
            to: s.to,
            ...(slotTeachers[s.id] ? { teacherId: slotTeachers[s.id] } : {}),
        });
    }
    return out;
}

function timeToMinutes(t: string): number {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
}

// Does this specific slot collide with any of the teacher's existing batches?
// Day names are compared case-insensitively — bundle schedules use "Monday",
// demo availabilities use "sunday".
export function findSlotTeacherConflict(
    slot: ScheduleSlotDef,
    teacher: TeacherDirectoryEntry,
    excludeBatchId?: string,
): string | null {
    // A teacher who's marked themselves flexible has said they can accommodate
    // overlapping demand anyway, so their existing schedule shouldn't block
    // assignment here.
    if (teacher.flexibleHours) return null;
    const from = timeToMinutes(slot.from);
    const to = timeToMinutes(slot.to);
    for (const b of teacher.existingBatches) {
        if (excludeBatchId && b.id === excludeBatchId) continue;
        for (const [day, val] of Object.entries(b.availability || {})) {
            if (day.toLowerCase() !== slot.day.toLowerCase() || !val?.enabled) continue;
            const bSlots = val.slots || (val.from && val.to ? [val] : []);
            for (const bs of bSlots) {
                if (!bs?.from || !bs?.to) continue;
                if (from < timeToMinutes(bs.to) && to > timeToMinutes(bs.from)) {
                    return `"${b.name}" (${bs.from}–${bs.to})`;
                }
            }
        }
    }
    return null;
}

export function formatTeacherSchedule(teacher: TeacherDirectoryEntry): string {
    const parts: string[] = [];
    for (const b of teacher.existingBatches) {
        for (const [day, val] of Object.entries(b.availability || {})) {
            if (!val?.enabled) continue;
            const slots = val.slots || (val.from && val.to ? [val] : []);
            for (const s of slots) parts.push(`${day.slice(0, 3)} ${s.from}–${s.to}`);
        }
    }
    return parts.join(" · ");
}

// Compact "who you picked" panel under the teacher MultiSelect — shows each
// selected teacher's current weekly commitments so the admin can slot-assign
// with the availability picture in view.
export function SelectedTeachersPanel({ teachers }: { teachers: TeacherDirectoryEntry[] }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    if (teachers.length === 0) return null;
    return (
        <Stack gap={6}>
            {teachers.map((t) => {
                const schedule = formatTeacherSchedule(t);
                return (
                    <Paper key={t.id} withBorder p="xs" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                        <Group justify="space-between" wrap="wrap" gap={6}>
                            <div>
                                <Group gap={6}>
                                    <Text size="sm" fw={600} style={{ color: c.textPrimary }}>{t.fullName}</Text>
                                    <Badge variant="outline" size="xs" color="gray" style={{ fontFamily: "monospace" }}>
                                        ID {shortId(t.id)}
                                    </Badge>
                                    {t.flexibleHours && <Badge variant="light" size="xs" color="teal">Flexible timing</Badge>}
                                </Group>
                                <Text size="xs" c="dimmed">{t.email}{t.phone ? ` · ${t.phone}` : ""}</Text>
                            </div>
                            <Group gap={6} align="center">
                                <IconClock size={13} color={c.textMuted} />
                                {schedule ? (
                                    <Text size="xs" c="dimmed" style={{ maxWidth: 380 }}>{schedule}</Text>
                                ) : (
                                    <Text size="xs" c="var(--success)">No existing batches - fully available</Text>
                                )}
                            </Group>
                        </Group>
                    </Paper>
                );
            })}
        </Stack>
    );
}

interface SlotScheduleEditorProps {
    slots: ScheduleSlotDef[];
    slotTeachers: Record<string, string>;
    onAssignTeacher: (slotId: string, teacherId: string | null) => void;
    // Admin can freely edit day/subject/timing per slot.
    onTimeChange: (slotId: string, field: "from" | "to", value: string) => void;
    onDayChange: (slotId: string, day: string) => void;
    onSubjectChange: (slotId: string, subject: string) => void;
    onRemoveSlot: (slotId: string) => void;
    onAddSlot: () => void;
    // Subjects offered in the per-slot Subject picker (the batch's/bundle's subjects).
    subjectOptions: string[];
    selectedTeachers: TeacherDirectoryEntry[];
    // Per-slot teacher pickers unlock only once at least one teacher AND one
    // student have been selected above.
    ready: boolean;
    excludeBatchId?: string;
}

// Fully-editable weekly slot list — day, subject, timing, and a teacher
// picker per slot, plus add/remove. Used both when a bundle's per-subject
// schedule template prefills slots (admin can still tweak everything) and
// when there's no template at all (admin builds the schedule from scratch).
export function SlotScheduleEditor({
    slots,
    slotTeachers,
    onAssignTeacher,
    onTimeChange,
    onDayChange,
    onSubjectChange,
    onRemoveSlot,
    onAddSlot,
    subjectOptions,
    selectedTeachers,
    ready,
    excludeBatchId,
}: SlotScheduleEditorProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const teacherOptions = selectedTeachers.map((t) => ({ value: t.id, label: t.fullName }));
    const teachersById = new Map(selectedTeachers.map((t) => [t.id, t]));
    const subjectSelectOptions = subjectOptions.map((s) => ({ value: s, label: s }));

    return (
        <Stack gap="sm">
            {slots.length > 0 && (
                <Stack gap={0} style={{ border: `1px solid ${c.border}`, borderRadius: 12, overflow: "hidden" }}>
                    {slots.map((slot, i) => {
                        const assignedId = slotTeachers[slot.id] || null;
                        const assigned = assignedId ? teachersById.get(assignedId) : undefined;
                        const conflict = assigned ? findSlotTeacherConflict(slot, assigned, excludeBatchId) : null;
                        return (
                            <div
                                key={slot.id}
                                style={{
                                    padding: "10px 12px",
                                    borderBottom: i === slots.length - 1 ? "none" : `1px solid ${c.border}`,
                                    backgroundColor: c.surfaceCard,
                                }}
                            >
                                <Group justify="space-between" wrap="wrap" gap="sm">
                                    <Group gap="sm" wrap="wrap">
                                        <Select
                                            size="xs"
                                            w={110}
                                            data={DAY_OPTIONS}
                                            value={slot.day.toLowerCase()}
                                            onChange={(v) => v && onDayChange(slot.id, v)}
                                            allowDeselect={false}
                                        />
                                        <input
                                            type="time"
                                            value={slot.from}
                                            onChange={(e) => onTimeChange(slot.id, "from", e.target.value)}
                                            style={{
                                                padding: "5px 8px",
                                                borderRadius: 6,
                                                border: `1px solid ${c.border}`,
                                                fontSize: 12,
                                                backgroundColor: c.surface,
                                                color: c.textPrimary,
                                            }}
                                        />
                                        <Text size="xs" c="dimmed">to</Text>
                                        <input
                                            type="time"
                                            value={slot.to}
                                            onChange={(e) => onTimeChange(slot.id, "to", e.target.value)}
                                            style={{
                                                padding: "5px 8px",
                                                borderRadius: 6,
                                                border: `1px solid ${c.border}`,
                                                fontSize: 12,
                                                backgroundColor: c.surface,
                                                color: c.textPrimary,
                                            }}
                                        />
                                        <Select
                                            size="xs"
                                            w={140}
                                            placeholder="Subject"
                                            data={subjectSelectOptions}
                                            value={slot.subject || null}
                                            onChange={(v) => v && onSubjectChange(slot.id, v)}
                                            allowDeselect={false}
                                        />
                                    </Group>
                                    <Group gap={6} wrap="nowrap">
                                        <Select
                                            size="xs"
                                            w={200}
                                            placeholder={ready ? "Assign teacher" : "Pick teacher & student first"}
                                            data={teacherOptions}
                                            value={assignedId}
                                            onChange={(v) => onAssignTeacher(slot.id, v)}
                                            disabled={!ready}
                                            searchable
                                            clearable
                                        />
                                        <Tooltip label="Remove slot" withArrow>
                                            <ActionIcon variant="light" color="red" onClick={() => onRemoveSlot(slot.id)}>
                                                <IconTrash size={15} />
                                            </ActionIcon>
                                        </Tooltip>
                                    </Group>
                                </Group>
                                {assigned && (
                                    <Group gap={6} mt={6} wrap="nowrap" align="flex-start">
                                        {conflict ? (
                                            <>
                                                <IconAlertTriangle size={13} color="var(--danger)" style={{ flexShrink: 0, marginTop: 2 }} />
                                                <Text size="xs" c="var(--danger)">
                                                    {assigned.fullName} already teaches {conflict} in this window.
                                                </Text>
                                            </>
                                        ) : (
                                            <>
                                                <IconCircleCheck size={13} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                                                <Text size="xs" c="var(--success)">
                                                    {assigned.fullName} is available {slot.day} {slot.from}–{slot.to}
                                                    {formatTeacherSchedule(assigned) ? ` (current: ${formatTeacherSchedule(assigned)})` : ""}.
                                                </Text>
                                            </>
                                        )}
                                    </Group>
                                )}
                            </div>
                        );
                    })}
                </Stack>
            )}
            <Button
                size="xs"
                variant="light"
                color="ocean"
                leftSection={<IconPlus size={14} />}
                onClick={onAddSlot}
                disabled={subjectOptions.length === 0}
                style={{ alignSelf: "flex-start" }}
            >
                Add slot
            </Button>
        </Stack>
    );
}
