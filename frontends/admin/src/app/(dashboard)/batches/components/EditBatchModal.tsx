"use client";
import { useMemo, useState, useEffect } from "react";
import {
    Modal,
    TextInput,
    Textarea,
    MultiSelect,
    NumberInput,
    Stack,
    Group,
    Button,
    Text,
    Divider,
    Badge,
    Paper,
    Switch,
    SegmentedControl,
    useMantineColorScheme,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconInfoCircle, IconPencil, IconLock, IconVideo } from "@tabler/icons-react";
import { ActionIcon, Loader, Tooltip } from "@mantine/core";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { colors, radii, spacing } from "@/theme/tokens";
import { EditClassModal, EditableClassEntry } from "@/components/EditClassModal";
import {
    SlotScheduleEditor,
    SelectedTeachersPanel,
    slotsFromAvailability,
    buildAvailabilityFromSlots,
    makeManualSlot,
    ScheduleSlotDef,
} from "./SlotScheduleEditor";
import { StudentDirectoryEntry, TeacherDirectoryEntry, Batch } from "../types";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface EditBatchModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    batch: Batch | null;
    onSaved: () => void;
}

interface FormValues {
    name: string;
    description: string;
    maxStudents: number;
    teacherIds: string[];
    studentIds: string[];
    startDate: Date | null;
    endDate: Date | null;
    parentsCanJoin: boolean;
    studentCamEnabled: boolean;
    studentMicEnabled: boolean;
    studentScreenshareEnabled: boolean;
    recordingEnabled: boolean;
    recordingMode: "livekit" | "client";
    whiteboardMode: "whiteboard" | "screenshare";
    teacherPaymentRate: number | "";
}

export function EditBatchModal({ opened, onClose, token, batch, onSaved }: EditBatchModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [submitting, setSubmitting] = useState(false);
    const [slotTeachers, setSlotTeachers] = useState<Record<string, string>>({});
    const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlotDef[]>([]);

    const [editClassTarget, setEditClassTarget] = useState<EditableClassEntry | null>(null);

    // One combined request for students+teachers (see CreateBatchModal/
    // ApproveBatchModal — all three fetch this same cluster) instead of two
    // separate concurrent requests.
    const { data: formData } = useSWR(opened && token ? ["/admin/batch-form-data", token] : null, swrFetcher);
    const { data: timetableData, isLoading: timetableLoading, mutate: mutateTimetable } = useSWR(
        opened && token && batch ? [`/admin/batches/${batch.id}/timetable`, token] : null,
        swrFetcher,
    );
    const timetableEntries: (EditableClassEntry & { dayOfWeek?: string })[] = timetableData?.timetable || [];

    const students: StudentDirectoryEntry[] = formData?.students || [];
    const teachers: TeacherDirectoryEntry[] = formData?.teachers || [];

    const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
    const teachersById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

    // The batch's own subject(s) — offered in each slot's Subject picker, same
    // set new manually-added slots default into.
    const subjectOptions = useMemo(
        () => (batch?.subject ? batch.subject.split(", ").filter(Boolean) : []),
        [batch?.subject],
    );

    const handleSlotTimeChange = (slotId: string, field: "from" | "to", value: string) => {
        setScheduleSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, [field]: value } : s)));
    };

    const form = useForm<FormValues>({
        initialValues: { name: "", description: "", maxStudents: 1, teacherIds: [], studentIds: [], startDate: null, endDate: null, parentsCanJoin: false, studentCamEnabled: true, studentMicEnabled: true, studentScreenshareEnabled: true, recordingEnabled: true, recordingMode: "client", whiteboardMode: "whiteboard", teacherPaymentRate: "" },
        validate: {
            name: (v) => (v.trim().length < 2 ? "Batch name is required" : null),
            teacherIds: (v) => (v.length === 0 ? "At least one teacher is required" : null),
            studentIds: (v) => (v.length === 0 ? "At least one student must remain in the batch" : null),
            teacherPaymentRate: (v) => (!batch?.isDemo && (v === "" || v === null || Number(v) < 0) ? "Teacher pay rate is required" : null),
        },
    });

    // Prefill everything from the batch each time it's (re)opened.
    useEffect(() => {
        if (!opened || !batch) return;
        const { slots, teachers: storedSlotTeachers } = slotsFromAvailability(batch.availability, batch.subject || "");
        const teacherIds = Array.from(
            new Set([...(batch.teacherId ? [batch.teacherId] : []), ...Object.values(storedSlotTeachers)]),
        );
        form.setValues({
            name: batch.name,
            description: batch.description || "",
            maxStudents: batch.maxStudents,
            teacherIds,
            studentIds: batch.students?.map((s) => s.id) || [],
            startDate: batch.startDate ? new Date(batch.startDate) : null,
            endDate: batch.endDate ? new Date(batch.endDate) : null,
            parentsCanJoin: !!batch.parentsCanJoin,
            studentCamEnabled: batch.studentCamEnabled ?? true,
            studentMicEnabled: batch.studentMicEnabled ?? true,
            studentScreenshareEnabled: batch.studentScreenshareEnabled ?? true,
            recordingEnabled: batch.recordingEnabled ?? true,
            recordingMode: batch.recordingMode ?? "client",
            whiteboardMode: batch.whiteboardMode ?? "whiteboard",
            teacherPaymentRate: batch.teacherPaymentRate ?? "",
        });
        setScheduleSlots(slots);
        // Slots with no stored teacher default to the batch's primary teacher.
        const initial: Record<string, string> = {};
        for (const s of slots) initial[s.id] = storedSlotTeachers[s.id] || batch.teacherId;
        setSlotTeachers(initial);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opened, batch?.id]);

    const selectedTeachers = form.values.teacherIds
        .map((id) => teachersById.get(id))
        .filter((t): t is TeacherDirectoryEntry => !!t);

    const slotsReady = form.values.teacherIds.length > 0 && form.values.studentIds.length > 0;

    // Drop slot assignments pointing at deselected teachers; refill from the
    // first selected teacher once ready.
    useEffect(() => {
        if (!opened) return;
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
    }, [opened, scheduleSlots, form.values.teacherIds, slotsReady]);

    const studentOptions = students.map((s) => ({
        value: s.id,
        label: `${s.fullName} [${shortId(s.id)}] - ${s.grade || "no grade"} - wants ${s.batchSizePreference || "?"}`,
    }));
    const teacherOptions = teachers.map((t) => {
        const subjectsTaught = Array.from(new Set(t.existingBatches.map((b) => b.subject).flatMap((s) => s.split(", "))));
        return { value: t.id, label: `${t.fullName} [${shortId(t.id)}] - teaches: ${subjectsTaught.join(", ") || "nothing yet"}` };
    });

    const handleSubmit = async (values: FormValues) => {
        if (!batch) return;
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
            const payload: any = {
                name: values.name,
                description: values.description || null,
                maxStudents: values.maxStudents,
                teacherIds: values.teacherIds,
                studentIds: values.studentIds,
                parentsCanJoin: values.parentsCanJoin,
                studentCamEnabled: values.studentCamEnabled,
                studentMicEnabled: values.studentMicEnabled,
                studentScreenshareEnabled: values.studentScreenshareEnabled,
                recordingEnabled: values.recordingEnabled,
                recordingMode: values.recordingMode,
                whiteboardMode: values.whiteboardMode,
            };
            if (values.startDate) {
                const start = values.startDate instanceof Date ? values.startDate : new Date(values.startDate as any);
                payload.startDate = start.toISOString();
            }
            if (values.endDate) {
                const end = values.endDate instanceof Date ? values.endDate : new Date(values.endDate as any);
                payload.endDate = end.toISOString();
            }
            // Only send the schedule when there's one to regenerate from — old
            // batches with no stored slots keep their existing classes untouched.
            if (scheduleSlots.length > 0) {
                payload.schedule = buildAvailabilityFromSlots(scheduleSlots, slotTeachers);
            }
            await apiFetch(`/admin/batches/${batch.id}`, token, {
                method: "PATCH",
                body: JSON.stringify(payload),
            });
            // editBatch's own payload doesn't carry a rate field (predates
            // per-batch rates) -- same separate PATCH CreateBatchModal uses.
            if (!batch.isDemo && values.teacherPaymentRate !== "") {
                await apiFetch(`/admin/batches/${batch.id}/teacher-payment-rate`, token, {
                    method: "PATCH",
                    body: JSON.stringify({ rate: Number(values.teacherPaymentRate) }),
                });
            }
            notifications.show({
                title: "Batch updated",
                message: `"${values.name}" was saved${scheduleSlots.length > 0 ? " and upcoming classes were regenerated" : ""}.`,
                color: "teal",
                icon: <IconCheck size={16} />,
            });
            onSaved();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    if (!batch) return null;

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <Stack gap={0}>
                    <Text size="xl" fw={700} style={{ color: c.textPrimary }}>Edit Batch</Text>
                    <Text size="xs" c="dimmed">{batch.subject} · {batch.grade}</Text>
                </Stack>
            }
            size="90%"
            radius={radii.xl}
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    maxHeight: "calc(100vh - 60px)",
                    backgroundColor: c.surfaceCard,
                    borderColor: c.border,
                    borderWidth: 1,
                    borderStyle: "solid",
                },
                header: { backgroundColor: c.surfaceCard, borderBottom: `1px solid ${c.border}` },
                body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
            }}
        >
            <form onSubmit={form.onSubmit(handleSubmit)} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <div style={{ flex: 1, overflowY: "auto", padding: spacing[6] }}>
                    <Stack gap="md">
                        <Group grow align="flex-end">
                            <TextInput label="Batch Name" required {...form.getInputProps("name")} />
                            <NumberInput label="Max students" min={1} {...form.getInputProps("maxStudents")} />
                        </Group>

                        {!batch?.isDemo && (
                            <NumberInput
                                label="Teacher pay rate (₹/month)"
                                description="What shows on the teacher's billing page for this batch."
                                min={0}
                                required
                                {...form.getInputProps("teacherPaymentRate")}
                            />
                        )}

                        <Textarea
                            label="Description"
                            placeholder="Optional notes visible to the teacher and students in this batch"
                            autosize
                            minRows={2}
                            {...form.getInputProps("description")}
                        />

                        <DatePickerInput
                            label="Start date"
                            placeholder="Batch start date"
                            clearable
                            {...form.getInputProps("startDate")}
                        />

                        <DatePickerInput
                            label="End date"
                            description="Drives both the teacher's withdraw-eligibility countdown and how many weekly classes get (re)generated when the schedule changes."
                            placeholder="Batch end date"
                            clearable
                            {...form.getInputProps("endDate")}
                        />

                        <Switch
                            label="Allow parents to join this batch's live classes"
                            description="Off by default. When on, a linked parent can watch (read-only - no mic/cam/whiteboard) while a class is live."
                            checked={form.values.parentsCanJoin}
                            onChange={(e) => form.setFieldValue("parentsCanJoin", e.currentTarget.checked)}
                        />

                        <Switch
                            label="Record classes in this batch"
                            description="On by default. Only affects classes scheduled from now on - already-scheduled or completed classes keep whatever setting they were created with."
                            checked={form.values.recordingEnabled}
                            onChange={(e) => form.setFieldValue("recordingEnabled", e.currentTarget.checked)}
                        />

                        {form.values.recordingEnabled && (
                            <div>
                                <Text size="sm" fw={500} mb={4}>Recording Mode</Text>
                                <Text size="xs" c="dimmed" mb="xs">
                                    Client-side captures via the teacher&apos;s browser (no LiveKit egress cost).
                                    LiveKit egress records server-side regardless of the teacher&apos;s
                                    connection. Only affects classes scheduled from now on.
                                </Text>
                                <SegmentedControl
                                    fullWidth
                                    value={form.values.recordingMode}
                                    onChange={(v) => form.setFieldValue("recordingMode", v as "livekit" | "client")}
                                    data={[
                                        { label: "Client-side (browser)", value: "client" },
                                        { label: "LiveKit egress", value: "livekit" },
                                    ]}
                                />
                            </div>
                        )}

                        <div>
                            <Text size="sm" fw={500} mb={4}>Whiteboard Mode</Text>
                            <Text size="xs" c="dimmed" mb="xs">
                                Screenshare: teacher&apos;s whiteboard reaches students only via a real
                                screenshare. Whiteboard: today&apos;s live-synced Excalidraw board, mirrored on
                                every student&apos;s screen. Applies to this batch&apos;s upcoming classes right
                                away, including already-scheduled ones - already-completed classes keep
                                whatever setting they were taught with.
                            </Text>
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

                        <Text size="sm" fw={500} mt="sm" mb={4}>Student device permissions</Text>
                        <Text size="xs" c="dimmed" mb="xs">
                            All on by default. Turning one off is enforced server-side - students can't just
                            re-enable it themselves.
                        </Text>
                        <Group grow mb="md">
                            <Switch
                                label="Camera"
                                checked={form.values.studentCamEnabled}
                                onChange={(e) => form.setFieldValue("studentCamEnabled", e.currentTarget.checked)}
                            />
                            <Switch
                                label="Microphone"
                                checked={form.values.studentMicEnabled}
                                onChange={(e) => form.setFieldValue("studentMicEnabled", e.currentTarget.checked)}
                            />
                            <Switch
                                label="Screen share"
                                checked={form.values.studentScreenshareEnabled}
                                onChange={(e) => form.setFieldValue("studentScreenshareEnabled", e.currentTarget.checked)}
                            />
                        </Group>

                        <Divider label="Teachers" labelPosition="left" />
                        <MultiSelect
                            label="Assign teachers"
                            placeholder="Search teachers"
                            description="Pick every teacher involved - assign one per weekly slot below."
                            data={teacherOptions}
                            searchable
                            required
                            {...form.getInputProps("teacherIds")}
                        />
                        <SelectedTeachersPanel teachers={selectedTeachers} />

                        <Divider label="Students" labelPosition="left" />
                        <MultiSelect
                            label="Allocated students"
                            placeholder="Search students"
                            data={studentOptions}
                            searchable
                            required
                            {...form.getInputProps("studentIds")}
                        />

                        <Divider label="Weekly schedule" labelPosition="left" />
                        <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                            <Group gap={6} wrap="nowrap" align="flex-start">
                                <IconInfoCircle size={14} color={c.textMuted} style={{ marginTop: 2, flexShrink: 0 }} />
                                <Text size="xs" c="dimmed">
                                    {scheduleSlots.length > 0
                                        ? "Adjust day, timing, subject or teacher for any slot, or add more. Saving regenerates all upcoming classes - classes already taught are untouched."
                                        : "This batch has no stored weekly schedule yet - add a slot below to give it one, or leave empty to keep its existing classes as they are."}
                                </Text>
                            </Group>
                        </Paper>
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
                            onAddSlot={() => setScheduleSlots((prev) => [...prev, makeManualSlot(subjectOptions)])}
                            subjectOptions={subjectOptions}
                            selectedTeachers={selectedTeachers}
                            ready={slotsReady}
                            excludeBatchId={batch.id}
                        />

                        {batch.isDemo && (
                            <Badge variant="light" color="grape" radius="xl" size="sm" style={{ alignSelf: "flex-start" }}>
                                Demo batch - single free class
                            </Badge>
                        )}

                        <Divider label="Produced timetable" labelPosition="left" />
                        <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                            <Group gap={6} wrap="nowrap" align="flex-start">
                                <IconInfoCircle size={14} color={c.textMuted} style={{ marginTop: 2, flexShrink: 0 }} />
                                <Text size="xs" c="dimmed">
                                    Every class generated for this batch. Edit any single occurrence with the pen -
                                    classes that already ran or have recordings are locked (only title/agenda editable)
                                    so their recordings stay attached.
                                </Text>
                            </Group>
                        </Paper>
                        {timetableLoading && <Loader size="sm" />}
                        {!timetableLoading && timetableEntries.length === 0 && (
                            <Text size="sm" c="dimmed">No classes have been generated for this batch yet.</Text>
                        )}
                        {timetableEntries.length > 0 && (
                            <Stack gap={6}>
                                {timetableEntries.map((e) => {
                                    const when = e.scheduledDate
                                        ? new Date(new Date(e.scheduledDate).getTime() + 5.5 * 60 * 60 * 1000)
                                        : null;
                                    return (
                                        <Paper
                                            key={e.timetableId || e.classId}
                                            withBorder
                                            p="xs"
                                            radius={radii.md}
                                            style={{ borderColor: c.border, backgroundColor: c.surfaceCard }}
                                        >
                                            <Group justify="space-between" wrap="nowrap" gap="sm">
                                                <Group gap="sm" wrap="nowrap" style={{ minWidth: 0, flex: 1 }}>
                                                    <Text size="xs" c="dimmed" style={{ width: 120, flexShrink: 0 }}>
                                                        {when ? when.toISOString().substring(0, 10) : "-"}
                                                        {e.startTime ? ` · ${e.startTime.substring(0, 5)}–${(e.endTime || "").substring(0, 5)}` : ""}
                                                    </Text>
                                                    <Text size="sm" fw={500} truncate style={{ color: c.textPrimary, minWidth: 0 }}>
                                                        {e.title || "Untitled class"}
                                                    </Text>
                                                </Group>
                                                <Group gap={6} wrap="nowrap" style={{ flexShrink: 0 }}>
                                                    {e.teacherName && <Text size="xs" c="dimmed">{e.teacherName}</Text>}
                                                    {e.hasRecording && (
                                                        <Tooltip label="Has recording">
                                                            <IconVideo size={14} color={c.textMuted} />
                                                        </Tooltip>
                                                    )}
                                                    <Badge size="xs" variant="light" color={e.status === "COMPLETED" ? "cyan" : e.status === "ACTIVE" ? "teal" : "gray"}>
                                                        {e.status}
                                                    </Badge>
                                                    <Tooltip label={e.editable === false ? "Locked - only title/agenda editable" : "Edit this class"}>
                                                        <ActionIcon
                                                            variant="light"
                                                            color="gray"
                                                            aria-label="Edit class"
                                                            disabled={!e.classId}
                                                            onClick={() => setEditClassTarget(e)}
                                                        >
                                                            {e.editable === false ? <IconLock size={14} /> : <IconPencil size={14} />}
                                                        </ActionIcon>
                                                    </Tooltip>
                                                </Group>
                                            </Group>
                                        </Paper>
                                    );
                                })}
                            </Stack>
                        )}
                    </Stack>
                </div>

                <Group justify="flex-end" p="md" style={{ borderTop: `1px solid ${c.border}`, backgroundColor: c.surfaceCard, flexShrink: 0 }}>
                    <Button variant="light" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button type="submit" color="var(--primary)" loading={submitting}>Save Changes</Button>
                </Group>
            </form>

            <EditClassModal
                opened={!!editClassTarget}
                onClose={() => setEditClassTarget(null)}
                token={token}
                entry={editClassTarget}
                onSaved={() => {
                    // Refresh only the timetable list — parent onSaved would close
                    // the whole batch modal, which a single-class edit shouldn't do.
                    mutateTimetable();
                }}
            />
        </Modal>
    );
}
