"use client";
import { useState, useMemo, useEffect } from "react";
import {
    Modal,
    TextInput,
    Textarea,
    Select,
    MultiSelect,
    SegmentedControl,
    NumberInput,
    Stack,
    Group,
    Button,
    Text,
    Divider,
    Badge,
    Box,
    Paper,
    Avatar,
    Switch,
    useMantineColorScheme,
} from "@mantine/core";
import { DatePickerInput, DateTimePicker } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconAlertTriangle, IconGift, IconExternalLink, IconCircleCheck } from "@tabler/icons-react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { colors, radii, spacing } from "@/theme/tokens";
import { AvailabilityValue } from "@/components/AvailabilityGrid";
import { OptionMultiSelect, OptionSelect } from "@/components/OptionMultiSelect";
import { BATCH_SIZE_OPTIONS } from "./batchOptions";
import {
    SlotScheduleEditor,
    SelectedTeachersPanel,
    slotsFromSubjectSchedule,
    buildAvailabilityFromSlots,
    makeManualSlot,
    ScheduleSlotDef,
} from "./SlotScheduleEditor";
import { StudentDirectoryEntry, TeacherDirectoryEntry, Bundle, DemoRequest } from "../types";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const DAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

// A demo is exactly one 2-hour class at a specific date/time — build the same
// {day: {enabled, slots}} shape the weekly-schedule generator expects, with a single
// slot, so createManualBatch can reuse generateBatchSchedule (weeks=1) instead of a
// separate code path.
function buildSingleClassAvailability(dateTime: Date | string): Record<string, AvailabilityValue> {
    // Mantine's DateTimePicker (@mantine/dates v9) hands back a date string
    // ("YYYY-MM-DD HH:mm:ss") at runtime despite the form typing this field as
    // `Date | null` — coerce defensively so this works regardless of which shape
    // actually arrives.
    const d = dateTime instanceof Date ? dateTime : new Date(dateTime);
    const day = DAY_NAMES[d.getDay()];
    const pad = (n: number) => String(n).padStart(2, "0");
    const from = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const toDate = new Date(d.getTime() + 120 * 60 * 1000);
    const to = `${pad(toDate.getHours())}:${pad(toDate.getMinutes())}`;
    return { [day]: { enabled: true, slots: [{ from, to }] } } as Record<string, AvailabilityValue>;
}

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

// Mirrors the server-side findTimeOverlap check (preferenceControllers.ts) so the
// admin sees the same conflict a booking would hit, before submitting.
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
    prefill?: { studentId?: string; requestId?: string; subjects?: string[]; grade?: string; board?: string; isDemo?: boolean; studentName?: string; demoTimeSlot?: string | null };
}

interface FormValues {
    name: string;
    description: string;
    bundleId: string;
    subjects: string[];
    grade: string;
    boardPreferred: string;
    batchSize: "solo" | "duo" | "squad";
    maxStudents: number;
    startDate: Date | null;
    endDate: Date | null;
    classDateTime: Date | null;
    teacherIds: string[];
    studentIds: string[];
    parentsCanJoin: boolean;
    studentCamEnabled: boolean;
    studentMicEnabled: boolean;
    studentScreenshareEnabled: boolean;
    recordingMode: "livekit" | "client";
    whiteboardMode: "whiteboard" | "screenshare";
    teacherPaymentRate: number | "";
}

export function CreateBatchModal({ opened, onClose, token, onCreated, prefill }: CreateBatchModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [isDemo, setIsDemo] = useState(!!prefill?.isDemo);
    const [selectedRequestId, setSelectedRequestId] = useState<string | undefined>(prefill?.requestId);
    const [slotTeachers, setSlotTeachers] = useState<Record<string, string>>({});
    const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlotDef[]>([]);
    const [submitting, setSubmitting] = useState(false);

    // Only offered when the modal was opened generically (no external prefill) — lets
    // the admin pick a pending request instead of hunting for the student manually.
    const showRequestPicker = !prefill?.studentId;

    // Opened directly from a single demo request's "Allocate Demo" button — the
    // request/student context is fully locked, so the modal reads as an approval
    // step (matches the Stitch "Approve Demo Request" framing) rather than the
    // generic "build a batch from scratch" flow.
    const isApprovalFlow = !!prefill?.isDemo && !showRequestPicker;

    // One combined request for students+teachers+bundles (all three modals
    // that build/edit/approve a batch need this same cluster) instead of
    // firing them as separate concurrent requests.
    const { data: formData } = useSWR(opened && token ? ["/admin/batch-form-data", token] : null, swrFetcher);
    const { data: requestsData } = useSWR(
        opened && token && showRequestPicker ? ["/admin/student-requests?status=pending", token] : null,
        swrFetcher,
    );

    const students: StudentDirectoryEntry[] = formData?.students || [];
    const teachers: TeacherDirectoryEntry[] = formData?.teachers || [];
    const bundleList: Bundle[] = isDemo ? [] : (formData?.bundles || []);
    const pendingRequests: DemoRequest[] = requestsData?.requests || [];

    const form = useForm<FormValues>({
        initialValues: {
            name: "",
            description: "",
            bundleId: "",
            subjects: prefill?.subjects || [],
            grade: prefill?.grade || "",
            boardPreferred: prefill?.board || "",
            batchSize: "solo",
            maxStudents: 1,
            startDate: null,
            endDate: null,
            classDateTime: null,
            teacherIds: [],
            studentIds: prefill?.studentId ? [prefill.studentId] : [],
            // Off by default — a parent watching a live class is opt-in per batch.
            parentsCanJoin: false,
            // On by default — normal classroom behavior; admin can restrict per batch.
            studentCamEnabled: true,
            studentMicEnabled: true,
            studentScreenshareEnabled: true,
            // Pre-filled from the selected bundle's template value below once one's
            // picked; defaults to 'client' for demo/bundleless batches (same default
            // as the backend).
            recordingMode: "client",
            // New batches default to screenshare (teacher's whiteboard delivered via
            // screenshare, not live data-sync) — admin can switch to "Whiteboard" any
            // time, at creation or later. Pre-filled from the bundle's template value
            // below once one's picked, same as recordingMode.
            whiteboardMode: "screenshare",
            // No global default silently governing pay anymore — every batch
            // must carry its own explicit rate, set here at creation time.
            teacherPaymentRate: "",
        },
        validate: {
            name: (v) => (v.trim().length < 2 ? "Batch name is required" : null),
            bundleId: (v) => (!isDemo && !v ? "Bundle is required" : null),
            subjects: (v) => (isDemo && v.length === 0 ? "At least one subject is required" : null),
            grade: (v) => (isDemo && !v ? "Grade is required" : null),
            teacherIds: (v) => (v.length === 0 ? "At least one teacher is required" : null),
            startDate: (v) => (!isDemo && !v ? "Start date is required" : null),
            classDateTime: (v) => (isDemo && !v ? "Class date & time is required" : null),
            studentIds: (v) => (v.length === 0 ? "Allocate at least one student" : null),
            teacherPaymentRate: (v) => (!isDemo && (v === "" || v === null || Number(v) < 0) ? "Teacher pay rate is required" : null),
        },
    });

    const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
    const teachersById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
    const bundlesById = useMemo(() => new Map(bundleList.map((b) => [b.id, b])), [bundleList]);

    const selectedBundle = form.values.bundleId ? bundlesById.get(form.values.bundleId) : undefined;

    const effectiveSubjects = isDemo ? form.values.subjects : (selectedBundle?.subjects || []);
    const effectiveGrades = isDemo ? (form.values.grade ? [form.values.grade] : []) : (selectedBundle?.grades || []);

    // The batch's weekly slots — subject/day come from the bundle's per-subject
    // schedule template; from/to timings are editable (admin can shift them),
    // seeded fresh whenever the bundle selection changes.
    useEffect(() => {
        setScheduleSlots(isDemo ? [] : slotsFromSubjectSchedule(selectedBundle?.subjectSchedule));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDemo, selectedBundle?.id]);

    // Template value: pre-fills the field below from the bundle just picked, but
    // only fires when the bundle SELECTION changes, not on every render — so it
    // never overwrites an admin's own edit to the field afterward.
    useEffect(() => {
        if (!isDemo && selectedBundle) form.setFieldValue("recordingMode", selectedBundle.recordingMode);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDemo, selectedBundle?.id]);

    useEffect(() => {
        if (!isDemo && selectedBundle) form.setFieldValue("whiteboardMode", selectedBundle.whiteboardMode);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDemo, selectedBundle?.id]);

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

    // Recommend the bundle that best matches the requirements carried over from a
    // selected request (subjects/grade/board) — only meaningful once those are known.
    const requirementSubjects = form.values.subjects;
    const requirementGrade = form.values.grade;
    const requirementBoard = form.values.boardPreferred;
    const hasRequirements = requirementSubjects.length > 0 || !!requirementGrade;

    const recommendedBundleId = useMemo(() => {
        if (isDemo || !hasRequirements) return null;
        let best: string | null = null;
        let bestScore = 0;
        for (const b of bundleList) {
            const subjectOverlap = b.subjects.filter((s) => requirementSubjects.includes(s)).length;
            const gradeMatch = requirementGrade && b.grades.includes(requirementGrade) ? 1 : 0;
            const boardMatch = requirementBoard && b.boards.includes(requirementBoard) ? 1 : 0;
            const score = subjectOverlap * 10 + gradeMatch * 5 + boardMatch * 2;
            if (score > bestScore) { bestScore = score; best = b.id; }
        }
        return best;
    }, [isDemo, hasRequirements, bundleList, requirementSubjects, requirementGrade, requirementBoard]);

    // Auto-preselect the recommendation once (only when a request was picked and no
    // bundle has been chosen yet) — doesn't fight a manual choice afterwards, since
    // bundleId is no longer empty once set either way.
    useEffect(() => {
        if (!isDemo && selectedRequestId && !form.values.bundleId && recommendedBundleId) {
            form.setFieldValue("bundleId", recommendedBundleId);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDemo, selectedRequestId, recommendedBundleId]);

    const bundleOptions = bundleList
        .map((b) => ({
            value: b.id,
            label: `${b.id === recommendedBundleId ? "Recommended - " : ""}${b.name} - ${b.subjects.join(", ")} (${b.grades.join(", ")}) - ₹${b.monthlyPrice}/mo`,
        }))
        .sort((a, b) => (a.value === recommendedBundleId ? -1 : b.value === recommendedBundleId ? 1 : 0));

    // Prefixing the label with the short ID (searchable substring, since
    // Mantine's MultiSelect filters on label text) lets admin search "A1B2"
    // and find the exact student/teacher even when several share a name.
    const studentOptions = students.map((s) => ({
        value: s.id,
        label: `${s.fullName} [${shortId(s.id)}] - ${s.grade || "no grade"} - wants ${s.batchSizePreference || "?"}`,
    }));

    const teacherOptions = teachers.map((t) => {
        const subjectsTaught = Array.from(new Set(t.existingBatches.map((b) => b.subject).flatMap((s) => s.split(", "))));
        return {
            value: t.id,
            label: `${t.fullName} [${shortId(t.id)}] - teaches: ${subjectsTaught.join(", ") || "nothing yet"}`,
        };
    });

    const requestOptions = pendingRequests.map((r) => ({
        value: r.id,
        label: `${r.studentName} - ${r.requestType === "demo" ? "demo" : "full batch"} - ${r.subjects.join(", ")} (${r.grade})`,
    }));

    const handlePickRequest = (requestId: string | null) => {
        setSelectedRequestId(requestId || undefined);
        if (!requestId) return;
        const request = pendingRequests.find((r) => r.id === requestId);
        if (!request) return;
        form.setFieldValue("subjects", request.subjects);
        form.setFieldValue("grade", request.grade);
        form.setFieldValue("boardPreferred", request.boardPreferred || "");
        form.setFieldValue("studentIds", Array.from(new Set([...form.values.studentIds, request.studentId])));
        setIsDemo(request.requestType === "demo");
    };

    // Teachers picked above who've never taught any of this batch's subjects —
    // a soft warning, not a blocker. batch.subject is a denormalized,
    // comma-joined string for combo batches ("Physics, Chemistry"), so this has
    // to split it into individual subjects before comparing — checking whether
    // effectiveSubjects contains the WHOLE joined string as one element almost
    // never matched, silently flagging experienced teachers as inexperienced.
    const inexperiencedTeachers = selectedTeachers.filter(
        (t) =>
            t.existingBatches.length > 0 &&
            effectiveSubjects.length > 0 &&
            !t.existingBatches.some((b) =>
                b.subject.split(",").map((s) => s.trim()).some((s) => effectiveSubjects.includes(s)),
            ),
    );

    const effectiveAvailability = isDemo
        ? (form.values.classDateTime ? buildSingleClassAvailability(form.values.classDateTime) : {})
        : buildAvailabilityFromSlots(scheduleSlots, slotTeachers);

    // Demo mode has no per-slot editor, so surface schedule conflicts against the
    // single class time here (bundle mode gets per-slot conflict feedback inside
    // SlotScheduleEditor instead). A teacher who's marked themselves flexible has
    // said they can accommodate overlapping demand anyway, so their existing
    // schedule shouldn't read as a hard conflict.
    const demoTeacherConflicts = isDemo
        ? selectedTeachers
            .filter((t) => !t.flexibleHours)
            .flatMap((t) =>
                t.existingBatches
                    .map((b) => ({ teacher: t, batch: b, conflict: findScheduleConflict(effectiveAvailability, b.availability) }))
                    .filter((x): x is { teacher: TeacherDirectoryEntry; batch: typeof t.existingBatches[number]; conflict: string } => !!x.conflict),
            )
        : [];

    const handleBatchSizeChange = (value: string) => {
        const opt = BATCH_SIZE_OPTIONS.find((o) => o.value === value);
        form.setFieldValue("batchSize", value as "solo" | "duo" | "squad");
        if (opt) form.setFieldValue("maxStudents", opt.maxStudents);
    };

    const handleSubmit = async (values: FormValues) => {
        if (!isDemo && scheduleSlots.length > 0) {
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
                teacherIds: values.teacherIds,
                name: values.name,
                description: values.description || undefined,
                maxStudents: values.maxStudents,
                studentIds: values.studentIds,
                requestId: selectedRequestId,
                parentsCanJoin: values.parentsCanJoin,
                studentCamEnabled: values.studentCamEnabled,
                studentMicEnabled: values.studentMicEnabled,
                studentScreenshareEnabled: values.studentScreenshareEnabled,
                recordingMode: values.recordingMode,
                whiteboardMode: values.whiteboardMode,
            };
            if (isDemo) {
                // Mantine's DateTimePicker (@mantine/dates v9) hands back a date string
                // ("YYYY-MM-DD HH:mm:ss", no timezone) at runtime despite the form typing
                // this field as `Date | null` — sending that raw string straight to the
                // backend meant `new Date(...)` there parsed it as the SERVER's local time
                // (UTC in Docker) instead of the admin's actual IST wall-clock time, shifting
                // the real instant by a full timezone offset and, via generateBatchSchedule's
                // day-of-week anchoring math, sometimes rolling the class a whole week later
                // than picked. Coerce to a real Date and send a proper ISO string instead, the
                // same defensive coercion buildSingleClassAvailability already does below.
                const classDate = values.classDateTime instanceof Date ? values.classDateTime : new Date(values.classDateTime as any);
                payload.subjects = values.subjects;
                payload.grade = values.grade;
                payload.startDate = classDate.toISOString();
                payload.availability = buildSingleClassAvailability(classDate);
            } else {
                const start = values.startDate instanceof Date ? values.startDate : new Date(values.startDate as any);
                payload.bundleId = values.bundleId;
                payload.startDate = start.toISOString();
                if (values.endDate) {
                    const end = values.endDate instanceof Date ? values.endDate : new Date(values.endDate as any);
                    payload.endDate = end.toISOString();
                }
                payload.availability = buildAvailabilityFromSlots(scheduleSlots, slotTeachers);
            }

            const created = await apiFetch("/admin/batches/create-manual", token, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            // Rate isn't part of create-manual's own insert (that endpoint predates
            // per-batch rates) — set it via the existing PATCH right after, same as
            // an admin editing it later would. Skipped for demo batches entirely.
            if (!isDemo && created?.batch?.id && values.teacherPaymentRate !== "") {
                await apiFetch(`/admin/batches/${created.batch.id}/teacher-payment-rate`, token, {
                    method: "PATCH",
                    body: JSON.stringify({ rate: Number(values.teacherPaymentRate) }),
                });
            }
            notifications.show({
                title: "Batch created",
                message: `"${values.name}" is scheduled and students have been notified.`,
                color: "teal",
                icon: <IconCheck size={16} />,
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

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <Stack gap={0}>
                    <Text size="xl" fw={700} style={{ color: c.textPrimary }}>
                        {isApprovalFlow ? "Approve Demo Request - Convert to Batch" : isDemo ? "Create Batch (Demo - Free)" : "Create Batch"}
                    </Text>
                    {isApprovalFlow && prefill?.requestId && (
                        <Text size="xs" c="dimmed">Reference #DEMO-{prefill.requestId.slice(0, 6).toUpperCase()}</Text>
                    )}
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
                        {isApprovalFlow && (
                            <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                                <Group justify="space-between" wrap="wrap">
                                    <Group gap="sm">
                                        <Avatar radius="xl" color="var(--primary)" size="md">
                                            {(prefill?.studentName || "?")[0]?.toUpperCase()}
                                        </Avatar>
                                        <div>
                                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Student</Text>
                                            <Text size="sm" fw={600}>{prefill?.studentName || "-"}</Text>
                                        </div>
                                    </Group>
                                    <div>
                                        <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Subject &amp; Grade</Text>
                                        <Text size="sm" fw={600}>{(prefill?.subjects || []).join(", ")} · {prefill?.grade}</Text>
                                    </div>
                                    {prefill?.demoTimeSlot && (
                                        <div>
                                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Requested Slot</Text>
                                            <Text size="sm" fw={600}>{prefill.demoTimeSlot}</Text>
                                        </div>
                                    )}
                                </Group>
                            </Paper>
                        )}

                        <TextInput label="Batch Name" placeholder='e.g. "10th Grade Maths - Evening"' required {...form.getInputProps("name")} />
                        <Textarea
                            label="Description"
                            placeholder="Optional notes visible to the teacher and students in this batch"
                            autosize
                            minRows={2}
                            {...form.getInputProps("description")}
                        />

                        {showRequestPicker && (
                            <Select
                                label="Prefill from request (optional)"
                                placeholder="Pick a pending student request"
                                data={requestOptions}
                                searchable
                                clearable
                                value={selectedRequestId || null}
                                onChange={handlePickRequest}
                            />
                        )}

                        {isDemo ? (
                            <>
                                <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: "var(--warning)", backgroundColor: "var(--surface)" }}>
                                    <Group gap={6}>
                                        <IconGift size={16} color="var(--warning)" />
                                        <Text size="xs" c="var(--warning)" fw={600}>
                                            Demo batch - free, no payment required, students can join immediately once scheduled.
                                        </Text>
                                    </Group>
                                </Paper>
                                <Group grow align="flex-start">
                                    <OptionMultiSelect type="subject" label="Subjects" required value={form.values.subjects} onChange={(v) => form.setFieldValue("subjects", v)} />
                                    <Stack gap="md" style={{ flex: 1 }}>
                                        <OptionSelect type="grade" label="Grade" required value={form.values.grade} onChange={(v) => form.setFieldValue("grade", v)} />
                                        <OptionSelect type="board" label="Board (optional)" value={form.values.boardPreferred} onChange={(v) => form.setFieldValue("boardPreferred", v)} />
                                    </Stack>
                                </Group>
                                <DateTimePicker
                                    label="Class date & time"
                                    placeholder="When is the demo class?"
                                    required
                                    minDate={new Date()}
                                    {...form.getInputProps("classDateTime")}
                                />
                                <Text size="xs" c="dimmed" mt={-8}>
                                    A demo is a single 2-hour class at this date and time - no recurring schedule.
                                </Text>
                            </>
                        ) : (
                            <>
                                <Select
                                    label="Bundle"
                                    placeholder="Select a pricing bundle"
                                    data={bundleOptions}
                                    searchable
                                    required
                                    {...form.getInputProps("bundleId")}
                                />
                                <Text size="xs" mt={-6}>
                                    <a
                                        href="/bundles"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ color: c.primary, display: "inline-flex", alignItems: "center", gap: 4 }}
                                    >
                                        Can&apos;t find the right bundle? Create one <IconExternalLink size={12} />
                                    </a>
                                </Text>
                                {selectedBundle && (
                                    <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                                        <Group gap={6} mb={4}>
                                            {selectedBundle.subjects.map((s) => <Badge key={s} size="sm" variant="light">{s}</Badge>)}
                                            {selectedBundle.grades.map((g) => <Badge key={g} size="sm" variant="light" color="cyan">{g}</Badge>)}
                                            {selectedBundle.boards.map((b) => <Badge key={b} size="sm" variant="outline" color="gray">{b}</Badge>)}
                                        </Group>
                                        <Text size="sm" fw={600}>₹{selectedBundle.monthlyPrice}/month per student</Text>
                                    </Paper>
                                )}
                            </>
                        )}

                        <Group grow align="flex-end">
                            <Stack gap={4}>
                                <Text size="sm" fw={500}>Batch size</Text>
                                <SegmentedControl
                                    fullWidth
                                    data={BATCH_SIZE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
                                    value={form.values.batchSize}
                                    onChange={handleBatchSizeChange}
                                />
                            </Stack>
                            <NumberInput label="Max students" min={1} {...form.getInputProps("maxStudents")} />
                        </Group>

                        {!isDemo && (
                            <NumberInput
                                label="Teacher pay rate (₹/month)"
                                description="Required — this is what shows on the teacher's billing page for this batch. Demo batches aren't paid, so this doesn't apply to them."
                                min={0}
                                required
                                {...form.getInputProps("teacherPaymentRate")}
                            />
                        )}

                        <Switch
                            label="Allow parents to join this batch's live classes"
                            description="Off by default. When on, a linked parent can watch (read-only - no mic/cam/whiteboard) while a class is live."
                            checked={form.values.parentsCanJoin}
                            onChange={(e) => form.setFieldValue("parentsCanJoin", e.currentTarget.checked)}
                        />

                        <Stack gap={4} mt="sm">
                            <Text size="sm" fw={500}>Recording Mode</Text>
                            <Text size="xs" c="dimmed">
                                {!isDemo && selectedBundle
                                    ? "Pre-filled from the selected bundle - change it here without affecting the bundle itself."
                                    : "Client-side captures via the teacher's browser (no LiveKit egress cost). LiveKit egress records server-side regardless of the teacher's connection."}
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
                        </Stack>

                        <Stack gap={4} mt="sm">
                            <Text size="sm" fw={500}>Whiteboard Mode</Text>
                            <Text size="xs" c="dimmed">
                                {!isDemo && selectedBundle
                                    ? "Pre-filled from the selected bundle - change it here without affecting the bundle itself."
                                    : "Screenshare: teacher's whiteboard reaches students only via a real screenshare (default for new batches). Whiteboard: today's live-synced Excalidraw board, mirrored on every student's screen."}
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
                        </Stack>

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

                        {!isDemo && (
                            <>
                                <DatePickerInput
                                    label="Start date"
                                    placeholder="When should this batch begin?"
                                    required
                                    minDate={new Date()}
                                    {...form.getInputProps("startDate")}
                                />
                                <Text size="xs" c="dimmed" mt={-8}>
                                    Classes are generated weekly from this date through the end date below (defaults to about 4 weeks after start if left blank).
                                </Text>
                                <DatePickerInput
                                    label="End date"
                                    description="Drives both the teacher's withdraw-eligibility countdown and how many weekly classes get generated for this batch — defaults to ~4 weeks after start if left blank."
                                    placeholder="When does this batch's paid run end?"
                                    minDate={form.values.startDate || new Date()}
                                    {...form.getInputProps("endDate")}
                                />
                            </>
                        )}

                        <Divider label="Teachers" labelPosition="left" />
                        <MultiSelect
                            label="Assign teachers"
                            placeholder="Search teachers"
                            description={isDemo ? "The first selected teacher runs the demo class." : "Pick every teacher involved - you'll assign one per weekly slot below."}
                            data={teacherOptions}
                            searchable
                            required
                            maxValues={isDemo ? 1 : undefined}
                            {...form.getInputProps("teacherIds")}
                        />
                        {inexperiencedTeachers.length > 0 && (
                            <Group gap={6}>
                                {inexperiencedTeachers.map((t) => (
                                    <Badge key={t.id} color="yellow" variant="light" size="sm" leftSection={<IconAlertTriangle size={12} />}>
                                        {t.fullName} hasn&apos;t taught {effectiveSubjects.join(", ") || "this subject"} before
                                    </Badge>
                                ))}
                            </Group>
                        )}
                        <SelectedTeachersPanel teachers={selectedTeachers} />
                        {isDemo && demoTeacherConflicts.length > 0 && (
                            <Paper withBorder p="xs" radius={radii.md} style={{ borderColor: "var(--danger)", backgroundColor: "var(--surface)" }}>
                                <Group gap={6} align="flex-start" wrap="nowrap">
                                    <IconAlertTriangle size={14} color="var(--danger)" style={{ marginTop: 2, flexShrink: 0 }} />
                                    <Stack gap={2}>
                                        <Text size="xs" fw={600} c="var(--danger)">Schedule conflict with existing batch(es):</Text>
                                        {demoTeacherConflicts.map(({ teacher, batch, conflict }) => (
                                            <Text key={`${teacher.id}-${batch.id}`} size="xs" c="var(--danger)">
                                                {teacher.fullName} - &quot;{batch.name}&quot; - {conflict}
                                            </Text>
                                        ))}
                                    </Stack>
                                </Group>
                            </Paper>
                        )}
                        {isDemo && demoTeacherConflicts.length === 0 && selectedTeachers.length > 0 && !!form.values.classDateTime && (
                            <Group gap={6}>
                                <IconCircleCheck size={14} color="var(--success)" />
                                <Text size="xs" c="var(--success)">Teacher is available for the selected slot.</Text>
                            </Group>
                        )}

                        <Divider label="Students" labelPosition="left" />
                        <MultiSelect
                            label="Allocate students"
                            placeholder="Search students"
                            data={studentOptions}
                            searchable
                            required
                            {...form.getInputProps("studentIds")}
                        />

                        {form.values.studentIds.length > 0 && (
                            <Stack gap="xs">
                                {form.values.studentIds.map((id) => {
                                    const s = studentsById.get(id);
                                    if (!s) return null;
                                    const sizeMismatch = !!(s.batchSizePreference && s.batchSizePreference !== form.values.batchSize);
                                    const subjectMismatch = !!(effectiveSubjects.length > 0 && !s.subjectSlots.some((slot) => effectiveSubjects.includes(slot.subject)));
                                    const gradeMismatch = !!(effectiveGrades.length > 0 && s.grade && !effectiveGrades.includes(s.grade));
                                    // A student who's marked themselves flexible has said they can
                                    // accommodate overlapping demand anyway, so their existing
                                    // schedule shouldn't read as a hard conflict.
                                    const studentConflicts = s.flexibleHours
                                        ? []
                                        : (s.existingBatches || [])
                                              .map((b) => ({ batch: b, conflict: findScheduleConflict(effectiveAvailability, b.availability) }))
                                              .filter((x): x is { batch: typeof s.existingBatches[number]; conflict: string } => !!x.conflict);
                                    return (
                                        <Box
                                            key={id}
                                            p="sm"
                                            style={{
                                                border: `1px solid ${c.border}`,
                                                borderRadius: radii.md,
                                                backgroundColor: c.surface,
                                            }}
                                        >
                                            <Group justify="space-between" wrap="wrap">
                                                <div>
                                                    <Group gap={6}>
                                                        <Text size="sm" fw={600}>{s.fullName}</Text>
                                                        <Badge variant="outline" size="xs" color="gray" style={{ fontFamily: "monospace" }}>
                                                            ID {shortId(s.id)}
                                                        </Badge>
                                                    </Group>
                                                    <Text size="xs" c="dimmed">{s.email} · {s.city || "no city"}</Text>
                                                </div>
                                                <Group gap={6}>
                                                    <Badge variant="outline" size="sm" color="gray">{s.grade || "no grade"}</Badge>
                                                    <Badge variant="outline" size="sm" color="gray">wants {s.batchSizePreference || "?"}</Badge>
                                                    {s.demoTimeSlot && <Badge variant="outline" size="sm" color="gray">demo: {s.demoTimeSlot}</Badge>}
                                                    {s.parentPhone && <Badge variant="outline" size="sm" color="gray">parent: {s.parentPhone}</Badge>}
                                                    {s.flexibleHours && <Badge variant="light" size="sm" color="teal">Flexible timing</Badge>}
                                                </Group>
                                            </Group>
                                            {(sizeMismatch || subjectMismatch || gradeMismatch) && (
                                                <Group gap={6} mt={6} wrap="nowrap" align="flex-start">
                                                    <IconAlertTriangle size={14} color="var(--warning)" style={{ marginTop: 2, flexShrink: 0 }} />
                                                    <Text size="xs" c="var(--warning)">
                                                        {sizeMismatch && `Wanted ${s.batchSizePreference}, batch is ${form.values.batchSize}. `}
                                                        {subjectMismatch && `No matching subject slot on file. `}
                                                        {gradeMismatch && `Student grade (${s.grade}) differs from batch grade (${effectiveGrades.join(", ")}).`}
                                                    </Text>
                                                </Group>
                                            )}
                                            {s.existingBatches.length > 0 && (
                                                <Text size="xs" c="dimmed" mt={6}>
                                                    Current schedule: {s.existingBatches.map((b) => `${b.subject} (${formatSchedule(b.availability)})`).join(" · ")}
                                                </Text>
                                            )}
                                            {studentConflicts.length > 0 && (
                                                <Group gap={6} mt={6} wrap="nowrap" align="flex-start">
                                                    <IconAlertTriangle size={14} color="var(--danger)" style={{ marginTop: 2, flexShrink: 0 }} />
                                                    <Stack gap={2}>
                                                        <Text size="xs" fw={600} c="var(--danger)">Schedule conflict with this student&apos;s existing batch(es):</Text>
                                                        {studentConflicts.map(({ batch, conflict }) => (
                                                            <Text key={batch.id} size="xs" c="var(--danger)">
                                                                &quot;{batch.name}&quot; - {conflict}
                                                            </Text>
                                                        ))}
                                                    </Stack>
                                                </Group>
                                            )}
                                        </Box>
                                    );
                                })}
                            </Stack>
                        )}

                        {!isDemo && (
                            <>
                                <Divider label="Weekly schedule" labelPosition="left" />
                                {!selectedBundle ? (
                                    <Text size="xs" c="dimmed">Select a bundle above to load its weekly schedule.</Text>
                                ) : (
                                    <>
                                        <Text size="xs" c="dimmed" mt={-8}>
                                            {scheduleSlots.length > 0
                                                ? "Subjects are prefilled from the bundle's per-subject schedule - adjust day, timing, subject or teacher for any slot, or add more."
                                                : "This bundle has no per-subject weekly schedule template - add slots below and assign a subject, timing and teacher to each."}
                                        </Text>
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
                            </>
                        )}
                    </Stack>
                </div>

                <Group justify="flex-end" p="md" style={{ borderTop: `1px solid ${c.border}`, backgroundColor: c.surfaceCard, flexShrink: 0 }}>
                    <Button variant="light" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button type="submit" color="var(--primary)" loading={submitting}>Create Batch</Button>
                </Group>
            </form>
        </Modal>
    );
}
