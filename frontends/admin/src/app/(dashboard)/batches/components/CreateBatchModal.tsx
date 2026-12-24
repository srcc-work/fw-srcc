"use client";
import { useState, useMemo, useEffect } from "react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { InfoTriangle, ExpandArrowTopRightSquare1 } from "@tailgrids/icons";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { resolveChartColor } from "@/lib/chartColors";
import { StepForm } from "@/components/ui/StepForm";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { useForm } from "@/lib/useForm";
import {
    TextInput,
    Textarea,
    Select,
    MultiSelect,
    SegmentedControl,
    NumberInput,
    Switch,
    Divider,
    DateInput,
} from "@/components/ui/FormFields";
import {
    SlotScheduleEditor,
    SelectedTeachersPanel,
    slotsFromSubjectSchedule,
    buildAvailabilityFromSlots,
    makeManualSlot,
    ScheduleSlotDef,
} from "./SlotScheduleEditor";
import { StudentDirectoryEntry, TeacherDirectoryEntry, Cohort } from "../types";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

function formatSchedule(availability: Record<string, any>): string {
    const parts: string[] = [];
    for (const [day, val] of Object.entries(availability || {})) {
        if (!val?.enabled) continue;
        const slots = val.slots || (val.from && val.to ? [val] : []);
        for (const s of slots) {
            parts.push(`${day.slice(0, 3).charAt(0).toUpperCase()}${day.slice(1, 3)} ${s.from}-${s.to}`);
        }
    }
    return parts.join(", ") || "Flexible timing";
}

function timeToMinutes(t: string): number {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
}

// Mirrors the server-side findTimeOverlap-style check so the admin sees the
// same conflict a booking would hit, before submitting.
function findScheduleConflict(a: Record<string, any>, b: Record<string, any>): string | null {
    for (const [day, aVal] of Object.entries(a || {})) {
        if (!aVal?.enabled) continue;
        const bVal = (b || {})[day];
        if (!bVal?.enabled) continue;
        const aSlots = aVal.slots || (aVal.from && aVal.to ? [aVal] : []);
        const bSlots = bVal.slots || (bVal.from && bVal.to ? [bVal] : []);
        for (const as of aSlots) {
            for (const bs of bSlots) {
                const aFrom = timeToMinutes(as.from), aTo = timeToMinutes(as.to);
                const bFrom = timeToMinutes(bs.from), bTo = timeToMinutes(bs.to);
                if (aFrom < bTo && aTo > bFrom) return `${day} ${as.from}-${as.to} overlaps with ${bs.from}-${bs.to}`;
            }
        }
    }
    return null;
}

interface CreateBatchModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    onCreated: () => void;
}

interface FormValues {
    name: string;
    description: string;
    cohortId: string;
    sectionName: string;
    maxStudents: number;
    startDate: Date | null;
    endDate: Date | null;
    teacherIds: string[];
    studentIds: string[];
    studentCamEnabled: boolean;
    studentMicEnabled: boolean;
    studentScreenshareEnabled: boolean;
    recordingMode: "livekit" | "client" | "economy";
    whiteboardMode: "whiteboard" | "screenshare";
    teacherPaymentRate: number | "";
}

export function CreateBatchModal({ opened, onClose, token, onCreated }: CreateBatchModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const [slotTeachers, setSlotTeachers] = useState<Record<string, string>>({});
    const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlotDef[]>([]);
    const [submitting, setSubmitting] = useState(false);

    const { data: formData } = useSWR(opened && token ? ["/admin/batch-form-data", token] : null, swrFetcher);

    const students: StudentDirectoryEntry[] = formData?.students || [];
    const teachers: TeacherDirectoryEntry[] = formData?.teachers || [];
    const cohortList: Cohort[] = formData?.cohorts || [];

    const form = useForm<FormValues>({
        initialValues: {
            name: "",
            description: "",
            cohortId: "",
            sectionName: "",
            maxStudents: 15,
            startDate: null,
            endDate: null,
            teacherIds: [],
            studentIds: [],
            // On by default - normal classroom behavior; admin can restrict per batch.
            studentCamEnabled: true,
            studentMicEnabled: true,
            studentScreenshareEnabled: true,
            // Pre-filled from the selected cohort's template value below once one's picked.
            recordingMode: "client",
            whiteboardMode: "screenshare",
            teacherPaymentRate: "",
        },
        validate: {
            name: (v) => (v.trim().length < 2 ? "Batch name is required" : null),
            cohortId: (v) => (!v ? "Class is required" : null),
            sectionName: (v) => (!v.trim() ? "Section name is required (e.g. A, B)" : null),
            teacherIds: (v) => (v.length === 0 ? "At least one teacher is required" : null),
            startDate: (v) => (!v ? "Start date is required" : null),
            studentIds: (v) => (v.length === 0 ? "Allocate at least one student" : null),
            teacherPaymentRate: (v) => (v === "" || v === null || Number(v) < 0 ? "Teacher pay rate is required" : null),
        },
    });

    const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
    const teachersById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
    const cohortsById = useMemo(() => new Map(cohortList.map((c) => [c.id, c])), [cohortList]);

    const selectedCohort = form.values.cohortId ? cohortsById.get(form.values.cohortId) : undefined;

    const effectiveSubjects = selectedCohort?.subjects || [];

    // The batch's weekly slots - subject/day come from the cohort's per-subject
    // schedule template; from/to timings are editable (admin can shift them),
    // seeded fresh whenever the cohort selection changes.
    useEffect(() => {
        setScheduleSlots(slotsFromSubjectSchedule(selectedCohort?.subjectSchedule));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCohort?.id]);

    // Template values: pre-fill from the cohort just picked, but only fire
    // when the cohort SELECTION changes, not on every render - so it never
    // overwrites an admin's own edit to the field afterward.
    useEffect(() => {
        if (selectedCohort) form.setFieldValue("recordingMode", selectedCohort.recordingMode);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCohort?.id]);

    useEffect(() => {
        if (selectedCohort) form.setFieldValue("whiteboardMode", selectedCohort.whiteboardMode);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedCohort?.id]);

    const handleSlotTimeChange = (slotId: string, field: "from" | "to", value: string) => {
        setScheduleSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, [field]: value } : s)));
    };

    const selectedTeachers = form.values.teacherIds
        .map((id) => teachersById.get(id))
        .filter((t): t is TeacherDirectoryEntry => !!t);

    // Per-slot teacher pickers unlock once at least one teacher AND one student
    // are selected above.
    const slotsReady = form.values.teacherIds.length > 0 && form.values.studentIds.length > 0;

    // Keep slot assignments consistent with the teacher selection: drop
    // assignments to deselected teachers, and default every unassigned slot to
    // the first selected teacher once picking is unlocked.
    useEffect(() => {
        setSlotTeachers((prev) => {
            const next: Record<string, string> = {};
            let changed = false;
            for (const s of scheduleSlots) {
                const cur = prev[s.id];
                if (cur && form.values.teacherIds.includes(cur)) next[s.id] = cur;
                else if (slotsReady) { next[s.id] = form.values.teacherIds[0]; changed = true; }
                else if (cur) changed = true;
            }
            if (Object.keys(prev).length !== Object.keys(next).length) changed = true;
            return changed ? next : prev;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scheduleSlots, form.values.teacherIds, slotsReady]);

    const cohortOptions = cohortList
        .filter((c) => c.isActive)
        .map((c) => ({
            value: c.id,
            label: `${c.name} - ${c.subjects.join(", ")} (${c.grade}) - ₹${c.fee}/mo`,
        }));

    // Prefixing the label with the short ID (searchable substring) lets admin
    // search "A1B2" and find the exact student/teacher even when several share
    // a name.
    const studentOptions = students.map((s) => ({
        value: s.id,
        label: `${s.fullName} [${shortId(s.id)}]`,
    }));

    const teacherOptions = teachers.map((t) => {
        const subjectsTaught = Array.from(new Set(t.existingBatches.map((b) => b.subject).flatMap((s) => s.split(", "))));
        return {
            value: t.id,
            label: `${t.fullName} [${shortId(t.id)}] - teaches: ${subjectsTaught.join(", ") || "nothing yet"}`,
        };
    });

    // Teachers picked above who've never taught any of this batch's subjects -
    // a soft warning, not a blocker. batch.subject is a denormalized,
    // comma-joined string for multi-subject cohorts ("Physics, Chemistry"), so
    // this has to split it into individual subjects before comparing.
    const inexperiencedTeachers = selectedTeachers.filter(
        (t) =>
            t.existingBatches.length > 0 &&
            effectiveSubjects.length > 0 &&
            !t.existingBatches.some((b) =>
                b.subject.split(",").map((s) => s.trim()).some((s) => effectiveSubjects.includes(s)),
            ),
    );

    const effectiveAvailability = buildAvailabilityFromSlots(scheduleSlots, slotTeachers);

    const handleSubmit = async (values: FormValues) => {
        if (scheduleSlots.length > 0) {
            const unassigned = scheduleSlots.filter((s) => !slotTeachers[s.id]);
            if (unassigned.length > 0) {
                notifications.show({
                    title: "Assign teachers to every slot",
                    message: `${unassigned.length} schedule slot(s) still need a teacher.`,
                    color: "red",
                });
                return;
            }
        }
        setSubmitting(true);
        try {
            const start = values.startDate instanceof Date ? values.startDate : new Date(values.startDate as any);
            const payload: any = {
                cohortId: values.cohortId,
                sectionName: values.sectionName.trim(),
                teacherIds: values.teacherIds,
                name: values.name,
                description: values.description || undefined,
                maxStudents: values.maxStudents,
                studentIds: values.studentIds,
                startDate: start.toISOString(),
                studentCamEnabled: values.studentCamEnabled,
                studentMicEnabled: values.studentMicEnabled,
                studentScreenshareEnabled: values.studentScreenshareEnabled,
                recordingMode: values.recordingMode,
                whiteboardMode: values.whiteboardMode,
                availability: buildAvailabilityFromSlots(scheduleSlots, slotTeachers),
            };
            if (values.endDate) {
                const end = values.endDate instanceof Date ? values.endDate : new Date(values.endDate as any);
                payload.endDate = end.toISOString();
            }

            const created = await apiFetch("/admin/batches/create-manual", token, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            // Rate isn't part of create-manual's own insert - set it via the
            // existing PATCH right after, same as an admin editing it later would.
            if (created?.batch?.id && values.teacherPaymentRate !== "") {
                await apiFetch(`/admin/batches/${created.batch.id}/teacher-payment-rate`, token, {
                    method: "PATCH",
                    body: JSON.stringify({ rate: Number(values.teacherPaymentRate) }),
                });
            }
            notifications.show({
                title: "Batch created",
                message: `"${values.name}" is scheduled and students have been notified.`,
                color: "teal",
            });
            form.reset();
            setScheduleSlots([]);
            setSlotTeachers({});
            onCreated();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    const v = form.values;
    return (
        <Modal opened={opened} onClose={onClose} title="Open a batch" description="Classes are created for every week from the start date, and everyone is told." size="xl">
            <StepForm submitLabel="Create batch" saving={submitting} onCancel={onClose} onSubmit={() => form.onSubmit(handleSubmit)()} steps={[
                {
                    title: "Class and dates", hint: "Which class this batch belongs to, and when it runs.",
                    check: () => v.name.trim().length < 2 ? "Enter a batch name." : !v.cohortId ? "Select a class." : !v.sectionName.trim() ? "Enter a section, for example A." : !v.startDate ? "Choose the start date." : v.endDate && new Date(v.endDate) < new Date(v.startDate) ? "The end date is before the start date." : null,
                    content: <>
                    <TextInput label="Batch Name" placeholder='e.g. "Achiever XI - Section A"' required {...form.getInputProps("name")} />
                    <Textarea
                        label="Description"
                        placeholder="Optional notes visible to the teacher and students in this batch"
                        minRows={2}
                        {...form.getInputProps("description")}
                    />

                    <div className="grid grid-cols-2 gap-3">
                        <Select
                            label="Class"
                            placeholder="Select a class"
                            data={cohortOptions}
                            required
                            {...form.getInputProps("cohortId")}
                        />
                        <TextInput
                            label="Section"
                            placeholder='e.g. "A"'
                            description="This class's parallel section label"
                            required
                            {...form.getInputProps("sectionName")}
                        />
                    </div>
                    <a
                        href="/cohorts"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs -mt-2 inline-flex items-center gap-1 w-fit"
                        style={{ color: c.primary }}
                    >
                        Can&apos;t find the right class? Create one <ExpandArrowTopRightSquare1 size={12} />
                    </a>
                    {selectedCohort && (
                        <div className="rounded-lg p-3" style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface }}>
                            <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                                {selectedCohort.subjects.map((s) => (
                                    <span key={s} className="text-xs font-medium rounded-full px-2 py-0.5" style={{ backgroundColor: colors.primary, color: "#FFFFFF" }}>
                                        {s}
                                    </span>
                                ))}
                                <span className="text-xs font-medium rounded-full px-2 py-0.5 text-white" style={{ backgroundColor: resolveChartColor("cyan.6") }}>
                                    {selectedCohort.grade}
                                </span>
                            </div>
                            <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>₹{selectedCohort.fee}/month per student</p>
                        </div>
                    )}

                    <DateInput
                        label="Start date"
                        placeholder="When should this batch begin?"
                        required
                        minDate={new Date()}
                        {...form.getInputProps("startDate")}
                    />
                    <p className="text-xs -mt-3" style={{ color: c.textMuted }}>
                        Classes are generated weekly from this date.
                    </p>
                    <DateInput
                        label="End date"
                        description="Leave blank to run indefinitely - admin ends the section by setting a date here later."
                        placeholder="Optional"
                        minDate={form.values.startDate || new Date()}
                        {...form.getInputProps("endDate")}
                    />

                    </>,
                },
                {
                    title: "People and pay", hint: "Teachers, students and the pay for each class.",
                    check: () => !v.teacherIds.length ? "Choose at least one teacher." : !v.studentIds.length ? "Choose at least one student." : v.teacherPaymentRate === "" || Number(v.teacherPaymentRate) < 0 ? "Enter the teacher's pay for each class. It can be 0." : v.maxStudents && v.studentIds.length > Number(v.maxStudents) ? `You chose ${v.studentIds.length} students, but the batch holds ${v.maxStudents}.` : null,
                    content: <>
                    <Divider label="Teachers" />
                    <MultiSelect
                        label="Assign teachers"
                        placeholder="Search teachers"
                        description="Pick every teacher involved - you'll assign one per weekly slot below."
                        data={teacherOptions}
                        searchable
                        required
                        {...form.getInputProps("teacherIds")}
                    />
                    {inexperiencedTeachers.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {inexperiencedTeachers.map((t) => (
                                <span
                                    key={t.id}
                                    className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 text-white"
                                    style={{ backgroundColor: "#854D0E" }}
                                >
                                    <InfoTriangle size={12} />
                                    {t.fullName} hasn&apos;t taught {effectiveSubjects.join(", ") || "this subject"} before
                                </span>
                            ))}
                        </div>
                    )}
                    <SelectedTeachersPanel teachers={selectedTeachers} />

                    <Divider label="Students" />
                    <MultiSelect
                        label="Allocate students"
                        placeholder="Search students"
                        data={studentOptions}
                        searchable
                        required
                        {...form.getInputProps("studentIds")}
                    />

                    {form.values.studentIds.length > 0 && (
                        <div className="flex flex-col gap-2">
                            {form.values.studentIds.map((id) => {
                                const s = studentsById.get(id);
                                if (!s) return null;
                                // A student who's marked themselves flexible has said they can
                                // accommodate overlapping demand anyway, so their existing
                                // schedule shouldn't read as a hard conflict.
                                const studentConflicts = s.flexibleHours
                                    ? []
                                    : (s.existingBatches || [])
                                          .map((b) => ({ batch: b, conflict: findScheduleConflict(effectiveAvailability, b.availability) }))
                                          .filter((x): x is { batch: typeof s.existingBatches[number]; conflict: string } => !!x.conflict);
                                return (
                                    <div key={id} className="rounded-lg p-2.5" style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface }}>
                                        <div className="flex items-center justify-between flex-wrap gap-1.5">
                                            <div>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-sm font-semibold" style={{ color: c.textPrimary }}>{s.fullName}</span>
                                                    <span className="text-xs font-mono rounded-full px-1.5 py-0.5" style={{ border: `1px solid ${c.border}`, color: c.textMuted }}>
                                                        ID {shortId(s.id)}
                                                    </span>
                                                </div>
                                                <p className="text-xs" style={{ color: c.textMuted }}>{s.email}</p>
                                            </div>
                                            {s.flexibleHours && (
                                                <span className="text-xs font-medium rounded-full px-1.5 py-0.5 text-white" style={{ backgroundColor: colors.success }}>
                                                    Flexible timing
                                                </span>
                                            )}
                                        </div>
                                        {s.existingBatches.length > 0 && (
                                            <p className="text-xs mt-1.5" style={{ color: c.textMuted }}>
                                                Current schedule: {s.existingBatches.map((b) => `${b.subject} (${formatSchedule(b.availability)})`).join(" · ")}
                                            </p>
                                        )}
                                        {studentConflicts.length > 0 && (
                                            <div className="flex items-start gap-1.5 mt-1.5">
                                                <InfoTriangle size={13} color={colors.danger} style={{ flexShrink: 0, marginTop: 2 }} />
                                                <div className="flex flex-col gap-0.5">
                                                    <p className="text-xs font-semibold" style={{ color: colors.danger }}>Schedule conflict with this student&apos;s existing batch(es):</p>
                                                    {studentConflicts.map(({ batch, conflict }) => (
                                                        <p key={batch.id} className="text-xs" style={{ color: colors.danger }}>
                                                            &quot;{batch.name}&quot; - {conflict}
                                                        </p>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <NumberInput label="Max students" min={1} {...form.getInputProps("maxStudents")} />

                    <NumberInput
                        label="Teacher pay rate (₹ per completed class)"
                        description="Required - this is what shows on the teacher's billing page for this batch."
                        min={0}
                        required
                        {...form.getInputProps("teacherPaymentRate")}
                    />

                    </>,
                },
                {
                    title: "Weekly timings", hint: "Day, time, subject and teacher for every class of the week.",
                    check: () => scheduleSlots.some((s) => !slotTeachers[s.id]) ? "Choose a teacher for every class of the week." : null,
                    content: <>
                    {!selectedCohort ? (
                        <p className="text-xs" style={{ color: c.textMuted }}>Select a class above to load its weekly schedule.</p>
                    ) : (
                        <>
                            <p className="text-xs -mt-2" style={{ color: c.textMuted }}>
                                {scheduleSlots.length > 0
                                    ? "Subjects are prefilled from the class's per-subject schedule - adjust day, timing, subject or teacher for any slot, or add more."
                                    : "This class has no per-subject weekly schedule template - add slots below and assign a subject, timing and teacher to each."}
                            </p>
                            <SlotScheduleEditor
                                slots={scheduleSlots}
                                slotTeachers={slotTeachers}
                                onAssignTeacher={(id, teacherId) =>
                                    setSlotTeachers((prev) => {
                                        const next = { ...prev };
                                        if (teacherId) next[id] = teacherId;
                                        else delete next[id];
                                        return next;
                                    })
                                }
                                onTimeChange={handleSlotTimeChange}
                                onDayChange={(id, day) =>
                                    setScheduleSlots((prev) => prev.map((s) => (s.id === id ? { ...s, day } : s)))
                                }
                                onSubjectChange={(id, subject) =>
                                    setScheduleSlots((prev) => prev.map((s) => (s.id === id ? { ...s, subject } : s)))
                                }
                                onRemoveSlot={(id) => {
                                    setScheduleSlots((prev) => prev.filter((s) => s.id !== id));
                                    setSlotTeachers((prev) => {
                                        const next = { ...prev };
                                        delete next[id];
                                        return next;
                                    });
                                }}
                                onAddSlot={() => setScheduleSlots((prev) => [...prev, makeManualSlot(effectiveSubjects)])}
                                subjectOptions={effectiveSubjects}
                                selectedTeachers={selectedTeachers}
                                ready={slotsReady}
                            />
                        </>
                    )}
                    </>,
                },
                { title: "Online class settings", hint: "Copied from the class. Change them only if this batch is different.", content: <>
                    <div className="flex flex-col gap-1 mt-2">
                        <p className="text-sm font-medium" style={{ color: c.textPrimary }}>Recording Mode</p>
                        <p className="text-xs" style={{ color: c.textMuted }}>
                            {selectedCohort
                                ? "Pre-filled from the selected class - change it here without affecting the class itself."
                                : "Client-side captures via the teacher's browser (no LiveKit egress cost). LiveKit egress records server-side regardless of the teacher's connection."}
                        </p>
                        <SegmentedControl
                            fullWidth
                            value={form.values.recordingMode}
                            onChange={(v) => form.setFieldValue("recordingMode", v as "livekit" | "client" | "economy")}
                            data={[
                                { label: "Client-side (browser)", value: "client" },
                                { label: "LiveKit egress", value: "livekit" },
                                { label: "Economy (screenshare only)", value: "economy" },
                            ]}
                        />
                        {form.values.recordingMode === "economy" && (
                            <p className="text-xs" style={{ color: c.textMuted }}>
                                Only the screenshare gets recorded — camera/mic streams keep playing live for
                                everyone as normal, they just aren&apos;t saved. Saved audio is a client-side
                                mix of the teacher&apos;s mic and every student&apos;s mic. Zero LiveKit
                                egress cost, same as Client-side.
                            </p>
                        )}
                    </div>

                    <div className="flex flex-col gap-1 mt-2">
                        <p className="text-sm font-medium" style={{ color: c.textPrimary }}>Whiteboard Mode</p>
                        <p className="text-xs" style={{ color: c.textMuted }}>
                            {selectedCohort
                                ? "Pre-filled from the selected class - change it here without affecting the class itself."
                                : "Screenshare: teacher's whiteboard reaches students only via a real screenshare. Whiteboard: today's live-synced Excalidraw board, mirrored on every student's screen."}
                        </p>
                        <SegmentedControl
                            fullWidth
                            value={form.values.whiteboardMode}
                            onChange={(v) => form.setFieldValue("whiteboardMode", v as "whiteboard" | "screenshare")}
                            data={[
                                { label: "Screenshare", value: "screenshare" },
                                { label: "Whiteboard (live sync)", value: "whiteboard" },
                            ]}
                        />
                    </div>

                    <p className="text-sm font-medium mt-2 mb-0.5" style={{ color: c.textPrimary }}>Student device permissions</p>
                    <p className="text-xs -mt-2 mb-1" style={{ color: c.textMuted }}>
                        All on by default. Turning one off is enforced server-side - students can&apos;t just re-enable it themselves.
                    </p>
                    <div className="grid grid-cols-3 gap-3 mb-2">
                        <Switch
                            label="Camera"
                            checked={form.values.studentCamEnabled}
                            onChange={(v) => form.setFieldValue("studentCamEnabled", v)}
                        />
                        <Switch
                            label="Microphone"
                            checked={form.values.studentMicEnabled}
                            onChange={(v) => form.setFieldValue("studentMicEnabled", v)}
                        />
                        <Switch
                            label="Screen share"
                            checked={form.values.studentScreenshareEnabled}
                            onChange={(v) => form.setFieldValue("studentScreenshareEnabled", v)}
                        />
                    </div>

                    </> },
            ]} />
        </Modal>
    );
}
