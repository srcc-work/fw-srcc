"use client";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { InfoTriangle, CheckCircle1, ClockThree, Plus, Trash1 } from "@tailgrids/icons";
import { colors } from "@/theme/tokens";
import { TeacherDirectoryEntry } from "../types";
import { shortId } from "@/lib/shortId";
import { Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

// One concrete weekly slot the batch will hold a class in. Subject/day come
// from the bundle's per-subject schedule (or the batch's stored availability
// when editing) and stay fixed; from/to are editable - the admin can shift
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
// A blank manually-added slot - day/subject/time all start at sane defaults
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
// Day names are compared case-insensitively - bundle schedules use "Monday",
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
                    return `"${b.name}" (${bs.from}-${bs.to})`;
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
            for (const s of slots) parts.push(`${day.slice(0, 3)} ${s.from}-${s.to}`);
        }
    }
    return parts.join(" · ");
}

// Compact "who you picked" panel under the teacher MultiSelect - shows each
// selected teacher's current weekly commitments so the admin can slot-assign
// with the availability picture in view.
export function SelectedTeachersPanel({ teachers }: { teachers: TeacherDirectoryEntry[] }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    if (teachers.length === 0) return null;
    return (
        <div className="flex flex-col gap-1.5">
            {teachers.map((t) => {
                const schedule = formatTeacherSchedule(t);
                return (
                    <div key={t.id} className="rounded-lg p-2.5" style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface }}>
                        <div className="flex items-center justify-between flex-wrap gap-1.5">
                            <div>
                                <div className="flex items-center gap-1.5">
                                    <span className="text-sm font-semibold" style={{ color: c.textPrimary }}>{t.fullName}</span>
                                    <span className="text-xs font-mono rounded-full px-1.5 py-0.5" style={{ border: `1px solid ${c.border}`, color: c.textMuted }}>
                                        ID {shortId(t.id)}
                                    </span>
                                    {t.flexibleHours && (
                                        <span className="text-xs font-medium rounded-full px-1.5 py-0.5 text-white" style={{ backgroundColor: colors.success }}>
                                            Flexible timing
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs" style={{ color: c.textMuted }}>{t.email}{t.phone ? ` · ${t.phone}` : ""}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <ClockThree size={13} color={c.textMuted} />
                                {schedule ? (
                                    <p className="text-xs" style={{ color: c.textMuted, maxWidth: 380 }}>{schedule}</p>
                                ) : (
                                    <p className="text-xs" style={{ color: colors.success }}>No existing batches - fully available</p>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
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

// Fully-editable weekly slot list - day, subject, timing, and a teacher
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

    // Day-lane board: one lane per weekday that has slots (Mon..Sun), the day
    // rail on the left, that day's slots stacked to its right. Day is still
    // editable per slot (moving it re-lanes the slot on the next render).
    const lanes = DAY_ORDER.map((day) => ({
        day,
        slots: slots.filter((s) => s.day.toLowerCase() === day),
    })).filter((l) => l.slots.length > 0);
    const knownDay = (d: string) => DAY_ORDER.includes(d.toLowerCase());
    const strays = slots.filter((s) => !knownDay(s.day));
    if (strays.length > 0) lanes.push({ day: "other", slots: strays });

    return (
        <div className="flex flex-col gap-3">
            {lanes.length > 0 && (
                <div
                    className="overflow-hidden rounded-xl"
                    style={{ border: `1px solid ${c.border}`, backgroundColor: c.surfaceCard }}
                >
                    {lanes.map((lane, li) => (
                        <div
                            key={lane.day}
                            className="grid grid-cols-[72px_minmax(0,1fr)] sm:grid-cols-[96px_minmax(0,1fr)]"
                            style={{ borderTop: li === 0 ? "none" : `1px solid ${c.border}` }}
                        >
                            <div
                                className="flex flex-col justify-start gap-0.5 px-3 py-3"
                                style={{ borderRight: `1px solid ${c.border}`, backgroundColor: c.surface }}
                            >
                                <span className="text-xs font-bold uppercase tracking-wide" style={{ color: c.textPrimary }}>
                                    {lane.day.slice(0, 3)}
                                </span>
                                <span className="text-[11px]" style={{ color: c.textMuted }}>
                                    {lane.slots.length} {lane.slots.length === 1 ? "slot" : "slots"}
                                </span>
                            </div>
                            <div className="min-w-0">
                                {lane.slots.map((slot, i) => {
                                    const assignedId = slotTeachers[slot.id] || null;
                                    const assigned = assignedId ? teachersById.get(assignedId) : undefined;
                                    const conflict = assigned ? findSlotTeacherConflict(slot, assigned, excludeBatchId) : null;
                                    return (
                                        <div
                                            key={slot.id}
                                            className="flex flex-col gap-2 px-3 py-3"
                                            style={{ borderTop: i === 0 ? "none" : `1px solid ${c.border}` }}
                                        >
                                            <div className="flex flex-wrap items-center gap-2">
                                                <input
                                                    type="time"
                                                    aria-label="Start time"
                                                    value={slot.from}
                                                    onChange={(e) => onTimeChange(slot.id, "from", e.target.value)}
                                                    className="rounded-md px-2 py-1.5 text-xs"
                                                    style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface, color: c.textPrimary }}
                                                />
                                                <span className="text-xs" style={{ color: c.textMuted }}>to</span>
                                                <input
                                                    type="time"
                                                    aria-label="End time"
                                                    value={slot.to}
                                                    onChange={(e) => onTimeChange(slot.id, "to", e.target.value)}
                                                    className="rounded-md px-2 py-1.5 text-xs"
                                                    style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface, color: c.textPrimary }}
                                                />
                                                <Select
                                                    data={DAY_OPTIONS}
                                                    value={slot.day.toLowerCase()}
                                                    onChange={(v) => v && onDayChange(slot.id, v)}
                                                    style={{ width: 118 }}
                                                />
                                                <Tooltip label="Remove slot">
                                                    <button
                                                        type="button"
                                                        onClick={() => onRemoveSlot(slot.id)}
                                                        className="ml-auto rounded-lg p-1.5 text-white hover:opacity-75"
                                                        style={{ backgroundColor: colors.danger }}
                                                        aria-label="Remove slot"
                                                    >
                                                        <Trash1 size={15} />
                                                    </button>
                                                </Tooltip>
                                            </div>
                                            <div className="grid gap-2 sm:grid-cols-2">
                                                <Select
                                                    placeholder="Subject"
                                                    data={subjectOptions}
                                                    value={slot.subject || null}
                                                    onChange={(v) => v && onSubjectChange(slot.id, v)}
                                                />
                                                <Select
                                                    placeholder={ready ? "Assign teacher" : "Pick teacher & student first"}
                                                    data={teacherOptions}
                                                    value={assignedId}
                                                    onChange={(v) => onAssignTeacher(slot.id, v)}
                                                    clearable
                                                    style={{ opacity: ready ? 1 : 0.6, pointerEvents: ready ? "auto" : "none" }}
                                                />
                                            </div>
                                            {assigned && (
                                                <div className="flex items-start gap-1.5">
                                                    {conflict ? (
                                                        <>
                                                            <InfoTriangle size={13} color={colors.danger} style={{ flexShrink: 0, marginTop: 2 }} />
                                                            <p className="text-xs" style={{ color: colors.danger }}>
                                                                {assigned.fullName} already teaches {conflict} in this window.
                                                            </p>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <CheckCircle1 size={13} color={colors.success} style={{ flexShrink: 0, marginTop: 2 }} />
                                                            <p className="text-xs" style={{ color: colors.success }}>
                                                                {assigned.fullName} is available {slot.day} {slot.from}-{slot.to}
                                                                {formatTeacherSchedule(assigned) ? ` (current: ${formatTeacherSchedule(assigned)})` : ""}.
                                                            </p>
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
            <Button
                size="xs"
                variant="outline"
                color="primary"
                leftSection={<Plus size={14} />}
                onClick={onAddSlot}
                disabled={subjectOptions.length === 0}
                className="self-start"
                type="button"
            >
                Add slot
            </Button>
        </div>
    );
}
