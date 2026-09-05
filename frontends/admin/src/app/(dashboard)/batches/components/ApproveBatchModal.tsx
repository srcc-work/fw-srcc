"use client";
import { useMemo, useState, useEffect } from "react";
import {
    Modal,
    TextInput,
    Textarea,
    MultiSelect,
    Stack,
    Group,
    Button,
    Text,
    Divider,
    Badge,
    Paper,
    useMantineColorScheme,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconAlertTriangle, IconShieldCheck, IconShieldX, IconReceipt, IconChalkboard, IconRefresh } from "@tabler/icons-react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { colors, radii, spacing } from "@/theme/tokens";
import {
    SlotScheduleEditor,
    SelectedTeachersPanel,
    slotsFromSubjectSchedule,
    buildSubjectScheduleFromSlots,
    makeManualSlot,
    ScheduleSlotDef,
} from "./SlotScheduleEditor";
import { StudentDirectoryEntry, TeacherDirectoryEntry, Batch, Bundle } from "../types";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface ApproveBatchModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    batch: Batch | null;
    onApproved: () => void;
}

interface FormValues {
    name: string;
    description: string;
    teacherIds: string[];
    studentIds: string[];
    startDate: Date | null;
    endDate: Date | null;
}

export function ApproveBatchModal({ opened, onClose, token, batch, onApproved }: ApproveBatchModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [submitting, setSubmitting] = useState(false);
    const [slotTeachers, setSlotTeachers] = useState<Record<string, string>>({});
    const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlotDef[]>([]);

    // One combined request for students+teachers+bundles (see CreateBatchModal/
    // EditBatchModal — all three fetch this same cluster) instead of three
    // separate concurrent requests.
    const { data: formData } = useSWR(opened && token ? ["/admin/batch-form-data", token] : null, swrFetcher);
    // Payment status/amount, live-Razorpay-verified authenticity, the
    // discount/promo breakdown, purchaser contact details, the
    // auto-assigned teacher's own contact details, and (for a renewal) the
    // original batch this one continues — everything an admin needs to
    // judge "is this a real purchase" before approving.
    const { data: purchaseDetails } = useSWR(
        opened && token && batch?.id ? [`/admin/batches/${batch.id}/purchase-details`, token] : null,
        swrFetcher,
    );

    const students: StudentDirectoryEntry[] = formData?.students || [];
    const teachers: TeacherDirectoryEntry[] = formData?.teachers || [];
    const bundleList: Bundle[] = formData?.bundles || [];
    const bundle = bundleList.find((b) => b.id === batch?.bundleId);
    const subjects = bundle?.subjects || (batch?.subject ? batch.subject.split(", ") : []);
    // No bundle -> this pending batch came from a demo request, not a paid
    // one. Demo batches are a single one-off class, never a recurring paid
    // run, so an end date is meaningless here — same reasoning CreateBatchModal
    // already hides it for (see its own isDemo gate).
    const isDemo = !batch?.bundleId;

    const studentsById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
    const teachersById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

    // The batch's weekly slots — subject/day come from the bundle's per-subject
    // schedule template; from/to timings are editable.
    const handleSlotTimeChange = (slotId: string, field: "from" | "to", value: string) => {
        setScheduleSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, [field]: value } : s)));
    };

    const form = useForm<FormValues>({
        initialValues: {
            name: "",
            description: "",
            teacherIds: [],
            studentIds: [],
            startDate: null,
            endDate: null,
        },
        validate: {
            name: (v) => (v.trim().length < 2 ? "Batch name is required" : null),
            teacherIds: (v) => (v.length === 0 ? "At least one teacher is required" : null),
            startDate: (v) => (!v ? "Start date is required" : null),
            studentIds: (v) => (v.length === 0 ? "At least one student is required" : null),
        },
    });

    // Reset form/state each time a different (or newly-opened) batch is presented.
    useEffect(() => {
        if (!opened || !batch) return;
        form.setValues({
            name: batch.name.replace(/ - pending approval - .*/, ""),
            description: batch.description || "",
            teacherIds: batch.teacherId ? [batch.teacherId] : [],
            studentIds: batch.students?.map((s) => s.id) || [],
            startDate: batch.startDate ? new Date(batch.startDate) : null,
            endDate: batch.endDate ? new Date(batch.endDate) : null,
        });
        setSlotTeachers({});
        setScheduleSlots(slotsFromSubjectSchedule(bundle?.subjectSchedule));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [opened, batch?.id, bundle?.id]);

    const selectedTeachers = form.values.teacherIds
        .map((id) => teachersById.get(id))
        .filter((t): t is TeacherDirectoryEntry => !!t);

    const slotsReady = form.values.teacherIds.length > 0 && form.values.studentIds.length > 0;

    // Keep slot assignments consistent with the teacher selection: drop
    // assignments to deselected teachers, default unassigned slots to the first
    // selected teacher once picking is unlocked.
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

    const studentOptions = students.map((s) => ({
        value: s.id,
        label: `${s.fullName} [${shortId(s.id)}] - ${s.grade || "no grade"} - wants ${s.batchSizePreference || "?"}`,
    }));
    const teacherOptions = teachers.map((t) => {
        const subjectsTaught = Array.from(new Set(t.existingBatches.map((b) => b.subject).flatMap((s) => s.split(", "))));
        return { value: t.id, label: `${t.fullName} [${shortId(t.id)}] - teaches: ${subjectsTaught.join(", ") || "nothing yet"}` };
    });

    // batch.subject is a denormalized, comma-joined string for combo batches
    // ("Physics, Chemistry") — split it before comparing against `subjects`, or
    // this almost never matches and flags experienced teachers as inexperienced.
    const inexperiencedTeachers = selectedTeachers.filter(
        (t) =>
            t.existingBatches.length > 0 &&
            !t.existingBatches.some((b) =>
                b.subject.split(",").map((s) => s.trim()).some((s) => subjects.includes(s)),
            ),
    );

    const handleSubmit = async (values: FormValues) => {
        if (!batch) return;
        if (scheduleSlots.length === 0) {
            notifications.show({
                title: "Schedule required",
                message: "Add at least one weekly slot before approving.",
                color: "red",
            });
            return;
        }
        const unassigned = scheduleSlots.filter((s) => !slotTeachers[s.id]);
        if (unassigned.length > 0) {
            notifications.show({
                title: "Assign teachers to every slot",
                message: `${unassigned.length} schedule slot(s) still need a teacher.`,
                color: "red",
            });
            return;
        }
        const payloadSchedule = buildSubjectScheduleFromSlots(scheduleSlots, slotTeachers);
        setSubmitting(true);
        try {
            const start = values.startDate instanceof Date ? values.startDate : new Date(values.startDate as any);
            const end = values.endDate instanceof Date ? values.endDate : values.endDate ? new Date(values.endDate as any) : null;
            await apiFetch(`/admin/batches/${batch.id}/approve`, token, {
                method: "PATCH",
                body: JSON.stringify({
                    name: values.name,
                    description: values.description || undefined,
                    teacherIds: values.teacherIds,
                    studentIds: values.studentIds,
                    startDate: start.toISOString(),
                    endDate: end ? end.toISOString() : undefined,
                    subjectSchedule: payloadSchedule,
                }),
            });
            notifications.show({
                title: "Batch approved",
                message: `"${values.name}" is scheduled and students have been notified.`,
                color: "teal",
                icon: <IconCheck size={16} />,
            });
            onApproved();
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
            title={<Text size="xl" fw={700} style={{ color: c.textPrimary }}>Approve Batch</Text>}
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
                        <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                            <Group gap={6}>
                                {subjects.map((s) => <Badge key={s} size="sm" variant="light">{s}</Badge>)}
                                {bundle && <Text size="xs" c="dimmed">from bundle &quot;{bundle.name}&quot; · ₹{batch.monthlyPrice}/mo · max {batch.maxStudents} students</Text>}
                            </Group>
                        </Paper>

                        {/* What purchasers said in the checkout wizard's pre-payment
                            step — informational only, deliberately not wired into any
                            field below. Admin still decides the real schedule/name/
                            description; this is just context for that decision. */}
                        {((batch.preferredTimeSlots && batch.preferredTimeSlots.length > 0) || (batch.students && batch.students.length > 0)) && (
                            <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                                <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb={6}>From checkout (info only)</Text>
                                {batch.preferredTimeSlots && batch.preferredTimeSlots.length > 0 && (
                                    <Group gap={6} mb={8}>
                                        <Text size="xs" c="dimmed">Preferred time{batch.preferredTimeSlots.length > 1 ? "s" : ""}:</Text>
                                        {batch.preferredTimeSlots.map((slot) => (
                                            <Badge key={slot} size="sm" variant="light" color="ocean">{slot}</Badge>
                                        ))}
                                    </Group>
                                )}
                                {batch.students && batch.students.length > 0 && (
                                    <Stack gap={6}>
                                        {batch.students.map((s) => {
                                            const detail = studentsById.get(s.id);
                                            if (!detail) return null;
                                            const parts = [
                                                detail.officialPhone ? `Phone: ${detail.officialPhone}` : null,
                                                detail.gender ? `Gender: ${detail.gender}` : null,
                                                detail.city ? `City: ${detail.city}` : null,
                                                detail.parentName ? `Parent: ${detail.parentName}${detail.parentPhone ? ` (${detail.parentPhone})` : ""}` : null,
                                            ].filter(Boolean);
                                            if (parts.length === 0 && !detail.officialName) return null;
                                            return (
                                                <Text key={s.id} size="xs" c="dimmed">
                                                    <Text span fw={600} c={c.textPrimary}>{detail.officialName || s.name}</Text>
                                                    {parts.length > 0 ? ` — ${parts.join(" · ")}` : ""}
                                                </Text>
                                            );
                                        })}
                                    </Stack>
                                )}
                            </Paper>
                        )}

                        {purchaseDetails?.success && purchaseDetails.isRenewal && purchaseDetails.renewalContext && (
                            <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: "var(--mantine-color-teal-6)", backgroundColor: c.surface }}>
                                <Group gap={6} mb={4}>
                                    <IconRefresh size={14} color="var(--mantine-color-teal-6)" />
                                    <Text size="xs" fw={700} c="teal" tt="uppercase">Renewal of an existing batch</Text>
                                </Group>
                                <Text size="xs" c="dimmed">
                                    Continues <Text span fw={600} c={c.textPrimary}>&quot;{purchaseDetails.renewalContext.name}&quot;</Text>
                                    {" "}({purchaseDetails.renewalContext.subject} · {purchaseDetails.renewalContext.grade})
                                    {purchaseDetails.renewalContext.previousAmount != null && (
                                        <> — previously paid ₹{purchaseDetails.renewalContext.previousAmount}/mo</>
                                    )}
                                </Text>
                            </Paper>
                        )}

                        {purchaseDetails?.success && (purchaseDetails.payments?.length > 0 || purchaseDetails.teacher) && (
                            <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                                <Group gap={6} mb={8}>
                                    <IconReceipt size={14} />
                                    <Text size="xs" fw={700} c="dimmed" tt="uppercase">Payment & authenticity</Text>
                                </Group>
                                <Stack gap={8}>
                                    {purchaseDetails.payments?.map((p: any) => {
                                        const auth = purchaseDetails.paymentAuthenticity?.find((a: any) => a.paymentId === p.id);
                                        return (
                                            <Group key={p.id} justify="space-between" wrap="wrap" gap={6}>
                                                <Group gap={6}>
                                                    <Badge size="sm" color={p.status === "paid" ? "teal" : p.status === "failed" ? "red" : "yellow"} variant="light">
                                                        {p.status}
                                                    </Badge>
                                                    <Text size="xs" fw={600} c={c.textPrimary}>₹{p.amount}</Text>
                                                    {p.paidAt && <Text size="xs" c="dimmed">paid {new Date(p.paidAt).toLocaleDateString()}</Text>}
                                                </Group>
                                                {auth?.verified ? (
                                                    <Group gap={4}>
                                                        <Badge
                                                            size="sm"
                                                            variant="light"
                                                            color={auth.amountMatches ? "teal" : "red"}
                                                            leftSection={<IconShieldCheck size={11} />}
                                                        >
                                                            {auth.testMode ? "Test-mode " : ""}Verified on Razorpay{!auth.amountMatches ? " — amount mismatch!" : ""}
                                                        </Badge>
                                                        {auth.gateway?.method && (
                                                            <Badge size="sm" variant="outline" color="gray" tt="uppercase">{auth.gateway.method}</Badge>
                                                        )}
                                                        {auth.gateway?.tax != null && auth.gateway.tax > 0 && (
                                                            <Badge size="sm" variant="outline" color="gray">tax ₹{auth.gateway.tax}</Badge>
                                                        )}
                                                    </Group>
                                                ) : (
                                                    <Badge size="sm" variant="light" color="orange" leftSection={<IconShieldX size={11} />}>
                                                        {auth?.reason || "Could not verify with gateway"}
                                                    </Badge>
                                                )}
                                            </Group>
                                        );
                                    })}

                                    {purchaseDetails.checkout && (
                                        <Text size="xs" c="dimmed">
                                            Charged ₹{purchaseDetails.checkout.rawTotal}
                                            {purchaseDetails.checkout.discountTotal > 0 && (
                                                <> − ₹{purchaseDetails.checkout.discountTotal} discount{purchaseDetails.checkout.promoCode ? ` (${purchaseDetails.checkout.promoCode})` : ""}</>
                                            )}
                                            {" "}= ₹{purchaseDetails.checkout.totalAmount} total, inclusive of taxes.
                                        </Text>
                                    )}

                                    {purchaseDetails.purchasers?.length > 0 && (
                                        <Stack gap={4}>
                                            <Text size="xs" fw={600} c="dimmed">Purchaser contact</Text>
                                            {purchaseDetails.purchasers.map((p: any) => (
                                                <Text key={p.id} size="xs" c="dimmed">
                                                    <Text span fw={600} c={c.textPrimary}>{p.name}</Text> — {p.email}
                                                    {p.phone ? ` · ${p.phone}` : ""}
                                                    {p.parentName ? ` · Parent: ${p.parentName}${p.parentPhone ? ` (${p.parentPhone})` : ""}` : ""}
                                                    {p.city ? ` · ${p.city}` : ""}
                                                </Text>
                                            ))}
                                        </Stack>
                                    )}

                                    {purchaseDetails.teacher && (
                                        <Group gap={6}>
                                            <IconChalkboard size={13} className="text-[var(--text-muted)]" />
                                            <Text size="xs" c="dimmed">
                                                Auto-assigned teacher: <Text span fw={600} c={c.textPrimary}>{purchaseDetails.teacher.name}</Text>
                                                {" "}({purchaseDetails.teacher.email}{purchaseDetails.teacher.phone ? `, ${purchaseDetails.teacher.phone}` : ""})
                                            </Text>
                                        </Group>
                                    )}
                                </Stack>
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

                        <DatePickerInput
                            label="Start date"
                            placeholder="When should this batch begin?"
                            required
                            minDate={new Date()}
                            {...form.getInputProps("startDate")}
                        />
                        <Text size="xs" c="dimmed" mt={-8}>
                            {isDemo
                                ? "This demo runs as a single class on this date, per the schedule below."
                                : "Classes are generated weekly from this date through the end date below (defaults to about 4 weeks after start if left blank), per the schedule below."}
                        </Text>

                        {!isDemo && (
                            <DatePickerInput
                                label="End date"
                                description="Drives both the teacher's withdraw-eligibility countdown and how many weekly classes get generated for this batch. Leave blank for a ~4-week default from the start date."
                                placeholder="Batch end date"
                                clearable
                                minDate={form.values.startDate || new Date()}
                                {...form.getInputProps("endDate")}
                            />
                        )}

                        <Divider label="Teachers" labelPosition="left" />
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
                            <Group gap={6}>
                                {inexperiencedTeachers.map((t) => (
                                    <Badge key={t.id} color="yellow" variant="light" size="sm" leftSection={<IconAlertTriangle size={12} />}>
                                        {t.fullName} hasn&apos;t taught {subjects.join(", ")} before
                                    </Badge>
                                ))}
                            </Group>
                        )}
                        <SelectedTeachersPanel teachers={selectedTeachers} />

                        <Divider label="Students" labelPosition="left" />
                        <MultiSelect
                            label="Allocate students"
                            placeholder="Search students"
                            data={studentOptions}
                            searchable
                            required
                            {...form.getInputProps("studentIds")}
                        />
                        <Text size="xs" c="dimmed" mt={-8}>
                            Pre-checked students already paid for this bundle+size - remove any that shouldn&apos;t be in this batch.
                        </Text>

                        <Divider label="Weekly schedule" labelPosition="left" />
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
                            onAddSlot={() => setScheduleSlots((prev) => [...prev, makeManualSlot(subjects)])}
                            subjectOptions={subjects}
                            selectedTeachers={selectedTeachers}
                            ready={slotsReady}
                        />
                    </Stack>
                </div>

                <Group
                    justify="flex-end"
                    p="md"
                    style={{ borderTop: `1px solid ${c.border}`, backgroundColor: c.surfaceCard, flexShrink: 0 }}
                >
                    <Button variant="light" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button type="submit" color="ocean" loading={submitting}>Approve Batch</Button>
                </Group>
            </form>
        </Modal>
    );
}
