"use client";
import { useMemo, useState, useEffect } from "react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { InfoCircle, Pencil1, Locked3, Video } from "@tailgrids/icons";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { useNotifications } from "@/lib/toast";
import { useForm } from "@/lib/useForm";
import {
    TextInput,
    Textarea,
    MultiSelect,
    NumberInput,
    Switch,
    Divider,
    SegmentedControl,
    DateInput,
} from "@/components/ui/FormFields";
import { EditClassModal, EditableClassEntry } from "@/components/EditClassModal";
import {
    SlotScheduleEditor,
    SelectedTeachersPanel,
    slotsFromAvailability,
    buildAvailabilityFromSlots,
    makeManualSlot,
    ScheduleSlotDef,
} from "./SlotScheduleEditor";
import { StudentDirectoryEntry, TeacherDirectoryEntry, Batch, Cohort } from "../types";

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
    studentCamEnabled: boolean;
    studentMicEnabled: boolean;
    studentScreenshareEnabled: boolean;
    recordingEnabled: boolean;
    recordingMode: "livekit" | "client" | "economy";
    whiteboardMode: "whiteboard" | "screenshare";
    teacherPaymentRate: number | "";
}

function StatusBadge({ status }: { status: string }) {
    const color = status === "COMPLETED" ? "#F87B1B" : status === "ACTIVE" ? colors.success : "#64748B";
    return (
        <span className="text-[10px] font-medium rounded-full px-1.5 py-0.5 shrink-0 text-white" style={{ backgroundColor: color }}>
            {status}
        </span>
    );
}

export function EditBatchModal({ opened, onClose, token, batch, onSaved }: EditBatchModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const [submitting, setSubmitting] = useState(false);
    const [slotTeachers, setSlotTeachers] = useState<Record<string, string>>({});
    const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlotDef[]>([]);

    const [editClassTarget, setEditClassTarget] = useState<EditableClassEntry | null>(null);

    // One combined request for students+teachers (see CreateBatchModal -
    // both fetch this same cluster) instead of two separate concurrent requests.
    const { data: formData } = useSWR(opened && token ? ["/admin/batch-form-data", token] : null, swrFetcher);
    const { data: timetableData, isLoading: timetableLoading, mutate: mutateTimetable } = useSWR(
        opened && token && batch ? [`/admin/batches/${batch.id}/timetable`, token] : null,
        swrFetcher,
    );
    const timetableEntries: (EditableClassEntry & { dayOfWeek?: string })[] = timetableData?.timetable || [];

    const students: StudentDirectoryEntry[] = formData?.students || [];
    const teachers: TeacherDirectoryEntry[] = formData?.teachers || [];
    const cohortList: Cohort[] = formData?.cohorts || [];

    const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
    const teachersById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
    const cohortsById = useMemo(() => new Map(cohortList.map((c) => [c.id, c])), [cohortList]);
    const cohortLabel = (batch && cohortsById.get(batch.cohortId)?.name) || "-";

    // The batch's own subject(s) - offered in each slot's Subject picker, same
    // set new manually-added slots default into.
    const subjectOptions = useMemo(
        () => (batch?.subject ? batch.subject.split(", ").filter(Boolean) : []),
        [batch?.subject],
    );

    const handleSlotTimeChange = (slotId: string, field: "from" | "to", value: string) => {
        setScheduleSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, [field]: value } : s)));
    };

    const form = useForm<FormValues>({
        initialValues: { name: "", description: "", maxStudents: 1, teacherIds: [], studentIds: [], startDate: null, endDate: null, studentCamEnabled: true, studentMicEnabled: true, studentScreenshareEnabled: true, recordingEnabled: true, recordingMode: "client", whiteboardMode: "whiteboard", teacherPaymentRate: "" },
        validate: {
            name: (v) => (v.trim().length < 2 ? "Batch name is required" : null),
            teacherIds: (v) => (v.length === 0 ? "At least one teacher is required" : null),
            studentIds: (v) => (v.length === 0 ? "At least one student must remain in the batch" : null),
            teacherPaymentRate: (v) => (v === "" || v === null || Number(v) < 0 ? "Teacher pay rate is required" : null),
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
        label: `${s.fullName} [${shortId(s.id)}] - ${s.batchCount} batch(es)`,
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
            // Only send the schedule when there's one to regenerate from - old
            // batches with no stored slots keep their existing classes untouched.
            if (scheduleSlots.length > 0) {
                payload.schedule = buildAvailabilityFromSlots(scheduleSlots, slotTeachers);
            }
            const saved = await apiFetch(`/admin/batches/${batch.id}`, token, {
                method: "PATCH",
                body: JSON.stringify(payload),
            });
            // editBatch's own payload doesn't carry a rate field (predates
            // per-batch rates) -- same separate PATCH CreateBatchModal uses.
            if (values.teacherPaymentRate !== "") {
                await apiFetch(`/admin/batches/${batch.id}/teacher-payment-rate`, token, {
                    method: "PATCH",
                    body: JSON.stringify({ rate: Number(values.teacherPaymentRate) }),
                });
            }
            if (scheduleSlots.length > 0 && saved?.classesGenerated === 0) {
                notifications.show({
                    title: "Saved, but no upcoming classes exist",
                    message: "The schedule produced no future classes. Check the start/end dates and weekly slots.",
                    color: "orange",
                });
                onSaved();
                return;
            }
            notifications.show({
                title: "Batch updated",
                message: `"${values.name}" was saved${scheduleSlots.length > 0 ? " and upcoming classes were regenerated" : ""}.`,
                color: "teal",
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
                <>
                    Edit Batch
                    <span className="block text-xs font-normal mt-0.5" style={{ color: c.textMuted }}>{batch.subject} · {batch.grade}</span>
                </>
            }
            size="xl" placement="drawer"
            noPadding
        >
            <form onSubmit={form.onSubmit(handleSubmit)} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
                    <div className="grid grid-cols-2 gap-3 items-end">
                        <TextInput label="Batch Name" required {...form.getInputProps("name")} />
                        <NumberInput label="Max students" min={1} {...form.getInputProps("maxStudents")} />
                    </div>

                    <NumberInput
                        label="Teacher pay rate (₹ per completed class)"
                        description="What shows on the teacher's billing page for this batch."
                        min={0}
                        required
                        {...form.getInputProps("teacherPaymentRate")}
                    />

                    <div className="grid grid-cols-2 gap-3">
                        <TextInput label="Cohort" value={cohortLabel} readOnly disabled />
                        <TextInput label="Section" value={batch.sectionName || "-"} readOnly disabled />
                    </div>
                    <p className="text-xs -mt-2" style={{ color: c.textMuted }}>
                        Cohort and section can&apos;t be changed after creation - delete and recreate the batch
                        if it was assigned to the wrong cohort.
                    </p>

                    <Textarea
                        label="Description"
                        placeholder="Optional notes visible to the teacher and students in this batch"
                        minRows={2}
                        {...form.getInputProps("description")}
                    />

                    <DateInput label="Start date" placeholder="Batch start date" {...form.getInputProps("startDate")} />

                    <DateInput
                        label="End date"
                        description="Drives both the teacher's withdraw-eligibility countdown and how many weekly classes get (re)generated when the schedule changes."
                        placeholder="Batch end date"
                        {...form.getInputProps("endDate")}
                    />

                    <Switch
                        label="Record classes in this batch"
                        checked={form.values.recordingEnabled}
                        onChange={(v) => form.setFieldValue("recordingEnabled", v)}
                    />
                    <p className="text-xs -mt-3" style={{ color: c.textMuted }}>
                        On by default. Only affects classes scheduled from now on - already-scheduled or completed classes keep whatever setting they were created with.
                    </p>

                    {form.values.recordingEnabled && (
                        <div>
                            <p className="text-sm font-medium mb-1" style={{ color: c.textPrimary }}>Recording Mode</p>
                            <p className="text-xs mb-2" style={{ color: c.textMuted }}>
                                Client-side captures via the teacher&apos;s browser (no LiveKit egress cost).
                                LiveKit egress records server-side regardless of the teacher&apos;s
                                connection. Only affects classes scheduled from now on.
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
                                <p className="text-xs mt-2" style={{ color: c.textMuted }}>
                                    Only the screenshare gets recorded — camera/mic streams keep playing live for
                                    everyone as normal, they just aren&apos;t saved. Saved audio is a client-side
                                    mix of the teacher&apos;s mic and every student&apos;s mic. Zero LiveKit
                                    egress cost, same as Client-side.
                                </p>
                            )}
                        </div>
                    )}

                    <div>
                        <p className="text-sm font-medium mb-1" style={{ color: c.textPrimary }}>Whiteboard Mode</p>
                        <p className="text-xs mb-2" style={{ color: c.textMuted }}>
                            Screenshare: teacher&apos;s whiteboard reaches students only via a real
                            screenshare. Whiteboard: today&apos;s live-synced Excalidraw board, mirrored on
                            every student&apos;s screen. Applies to this batch&apos;s upcoming classes right
                            away, including already-scheduled ones - already-completed classes keep
                            whatever setting they were taught with.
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

                    <Divider label="Teachers" />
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

                    <Divider label="Students" />
                    <MultiSelect
                        label="Allocated students"
                        placeholder="Search students"
                        data={studentOptions}
                        searchable
                        required
                        {...form.getInputProps("studentIds")}
                    />

                    <Divider label="Weekly schedule" />
                    <div className="rounded-lg p-3 flex items-start gap-1.5" style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface }}>
                        <InfoCircle size={14} color={c.textMuted} style={{ marginTop: 2, flexShrink: 0 }} />
                        <p className="text-xs" style={{ color: c.textMuted }}>
                            {scheduleSlots.length > 0
                                ? "Adjust day, timing, subject or teacher for any slot, or add more. Saving regenerates all upcoming classes - classes already taught are untouched."
                                : "This batch has no stored weekly schedule yet - add a slot below to give it one, or leave empty to keep its existing classes as they are."}
                        </p>
                    </div>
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

                    <Divider label="Produced timetable" />
                    <div className="rounded-lg p-3 flex items-start gap-1.5" style={{ border: `1px solid ${c.border}`, backgroundColor: c.surface }}>
                        <InfoCircle size={14} color={c.textMuted} style={{ marginTop: 2, flexShrink: 0 }} />
                        <p className="text-xs" style={{ color: c.textMuted }}>
                            Every class generated for this batch. Edit any single occurrence with the pen -
                            classes that already ran or have recordings are locked (only title/agenda editable)
                            so their recordings stay attached.
                        </p>
                    </div>
                    {timetableLoading && (
                        <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                    )}
                    {!timetableLoading && timetableEntries.length === 0 && (
                        <p className="text-sm" style={{ color: c.textMuted }}>No classes have been generated for this batch yet.</p>
                    )}
                    {timetableEntries.length > 0 && (
                        <div className="flex flex-col gap-1.5">
                            {timetableEntries.map((e) => {
                                const when = e.scheduledDate
                                    ? new Date(new Date(e.scheduledDate).getTime() + 5.5 * 60 * 60 * 1000)
                                    : null;
                                return (
                                    <div
                                        key={e.timetableId || e.classId}
                                        className="rounded-lg px-3 py-2"
                                        style={{ border: `1px solid ${c.border}`, backgroundColor: c.surfaceCard }}
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <span className="text-xs shrink-0" style={{ width: 120, color: c.textMuted }}>
                                                    {when ? when.toISOString().substring(0, 10) : "-"}
                                                    {e.startTime ? ` · ${e.startTime.substring(0, 5)}-${(e.endTime || "").substring(0, 5)}` : ""}
                                                </span>
                                                <span className="text-sm font-medium truncate min-w-0" style={{ color: c.textPrimary }}>
                                                    {e.title || "Untitled class"}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {e.teacherName && <span className="text-xs" style={{ color: c.textMuted }}>{e.teacherName}</span>}
                                                {e.hasRecording && (
                                                    <Tooltip label="Has recording">
                                                        <Video size={14} color={c.textMuted} />
                                                    </Tooltip>
                                                )}
                                                <StatusBadge status={e.status} />
                                                <Tooltip label={e.editable === false ? "Locked - only title/agenda editable" : "Edit this class"}>
                                                    <button
                                                        type="button"
                                                        disabled={!e.classId}
                                                        onClick={() => setEditClassTarget(e)}
                                                        className="rounded-md p-1.5 disabled:opacity-40 hover:opacity-75"
                                                        style={{ backgroundColor: `${c.textMuted}1A`, color: c.textMuted }}
                                                        aria-label="Edit class"
                                                    >
                                                        {e.editable === false ? <Locked3 size={14} /> : <Pencil1 size={14} />}
                                                    </button>
                                                </Tooltip>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2 p-4 shrink-0" style={{ borderTop: `1px solid ${c.border}`, backgroundColor: c.surfaceCard }}>
                    <Button type="button" variant="outline" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button type="submit" color="primary" loading={submitting}>Save Changes</Button>
                </div>
            </form>

            <EditClassModal
                opened={!!editClassTarget}
                onClose={() => setEditClassTarget(null)}
                token={token}
                entry={editClassTarget}
                onSaved={() => {
                    // Refresh only the timetable list - parent onSaved would close
                    // the whole batch modal, which a single-class edit shouldn't do.
                    mutateTimetable();
                }}
            />
        </Modal>
    );
}
