"use client";
import { useState, useEffect } from "react";
import useSWR from "swr";
import {
    Modal,
    Stack,
    Group,
    Text,
    Avatar,
    Badge,
    Loader,
    Center,
    Button,
    TextInput,
    NumberInput,
    Paper,
    Switch,
    useMantineColorScheme,
} from "@mantine/core";
import { IconEdit, IconCheck, IconX, IconMessageCircle, IconSchool, IconReceipt2, IconRotateClockwise2 } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));
import { apiFetch } from "@/lib/portal";
import { useRouter } from "next/navigation";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { colors, radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentDetail {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    phone: string | null;
    location: string | null;
    preferredLanguage: string | null;
    grade: string | null;
    boardPreferred: string | null;
    languagePreferred: string | null;
    gender: string | null;
    city: string | null;
    parentName: string | null;
    parentPhone: string | null;
    batchSizePreference: string | null;
    demoTimeSlot: string | null;
    notes: string | null;
    flexibleHours: boolean;
    demoTrialLimit: number;
    demoTrialsUsed: number;
    isBanned: boolean;
    suspendedUntil: string | null;
    batches: {
        id: string;
        name: string;
        subject: string;
        grade: string;
        teacherName: string;
        monthlyPrice: number | null;
        approved: boolean;
        isDemo: boolean;
    }[];
    payments: { id: string; amount: number; status: string; createdAt: string; paidAt: string | null }[];
    totalPaid: number;
}

interface EditForm {
    fullName: string;
    phone: string;
    location: string;
    preferredLanguage: string;
    grade: string;
    boardPreferred: string;
    city: string;
    gender: string;
    parentName: string;
    parentPhone: string;
    flexibleHours: boolean;
    demoTrialLimit: number;
}

function InfoField({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <Text size="xs" c="dimmed" tt="uppercase" fw={700} mb={2}>{label}</Text>
            <Text size="sm" fw={500}>{value}</Text>
        </div>
    );
}

export function StudentDetailModal({
    opened,
    onClose,
    token,
    studentId,
    startInEditMode,
    onSaved,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    studentId: string | null;
    startInEditMode?: boolean;
    onSaved?: () => void;
}) {
    const router = useRouter();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState<EditForm | null>(null);

    const { data, isLoading, mutate } = useSWR(
        opened && token && studentId ? [`/admin/students/${studentId}`, token] : null,
        swrFetcher,
    );
    const student: StudentDetail | null = data?.student || null;

    useEffect(() => {
        if (opened) setEditing(!!startInEditMode);
    }, [opened, startInEditMode, studentId]);

    useEffect(() => {
        if (student) {
            setForm({
                fullName: student.fullName,
                phone: student.phone || "",
                location: student.location || "",
                preferredLanguage: student.preferredLanguage || "",
                grade: student.grade || "",
                boardPreferred: student.boardPreferred || "",
                city: student.city || "",
                gender: student.gender || "",
                parentName: student.parentName || "",
                parentPhone: student.parentPhone || "",
                flexibleHours: student.flexibleHours,
                demoTrialLimit: student.demoTrialLimit,
            });
        }
    }, [student]);

    const handleSave = async () => {
        if (!studentId || !form) return;
        if (form.phone.trim() && !isValidIndianPhone(form.phone)) {
            notifications.show({ title: "Invalid phone number", message: "Enter a valid 10-digit mobile number (e.g. 98765 43210).", color: "red" });
            return;
        }
        if (form.parentPhone.trim() && !isValidIndianPhone(form.parentPhone)) {
            notifications.show({ title: "Invalid parent phone number", message: "Enter a valid 10-digit mobile number (e.g. 98765 43210).", color: "red" });
            return;
        }
        setSaving(true);
        try {
            await apiFetch(`/admin/students/${studentId}`, token, {
                method: "PATCH",
                body: JSON.stringify({
                    fullName: form.fullName,
                    phone: form.phone || null,
                    location: form.location || null,
                    preferredLanguage: form.preferredLanguage || null,
                    grade: form.grade || undefined,
                    boardPreferred: form.boardPreferred || null,
                    city: form.city || null,
                    gender: form.gender || null,
                    parentName: form.parentName || null,
                    parentPhone: form.parentPhone || null,
                    flexibleHours: form.flexibleHours,
                    demoTrialLimit: form.demoTrialLimit,
                }),
            });
            notifications.show({ title: "Saved", message: "Student profile updated.", color: "teal" });
            setEditing(false);
            mutate();
            onSaved?.();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            withCloseButton={false}
            size="100%"
            radius={radii.xl}
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    height: "88vh",
                    backgroundColor: c.surfaceCard,
                    borderColor: c.border,
                    borderWidth: 1,
                    borderStyle: "solid",
                },
                body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" },
            }}
        >
            {isLoading && (
                <Center style={{ flex: 1 }}>
                    <Loader color="blue" />
                </Center>
            )}

            {!isLoading && student && (
                <>
                    {/* Fixed header */}
                    <div style={{ flexShrink: 0, padding: "24px 32px", borderBottom: `1px solid ${c.border}` }}>
                        <Group align="center" wrap="nowrap">
                            <Avatar src={student.avatarUrl} radius={72} size={72} color="teal">
                                {student.fullName?.[0]?.toUpperCase()}
                            </Avatar>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <Text fw={800} size="xl" truncate>{student.fullName}</Text>
                                <Text size="sm" c="dimmed" truncate>{student.email}</Text>
                                <Group gap={6} mt={8}>
                                    <Badge variant="outline" color="gray" size="sm" style={{ fontFamily: "monospace" }}>ID {shortId(student.id)}</Badge>
                                    <AccountStatusBadge isBanned={student.isBanned} suspendedUntil={student.suspendedUntil} />
                                    {student.flexibleHours && <Badge variant="light" color="teal" size="sm">Flexible timing</Badge>}
                                    {student.grade && <Badge variant="light" color="cyan" size="sm">{student.grade}</Badge>}
                                </Group>
                            </div>
                            <Button variant="light" color="gray" onClick={onClose}>
                                Close
                            </Button>
                        </Group>
                    </div>

                    {/* Scrollable body */}
                    <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px" }}>
                        {!editing ? (
                            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
                                <Stack gap="lg">
                                    <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Profile</Text>
                                        <Stack gap="sm">
                                            <InfoField label="Phone" value={student.phone || "-"} />
                                            <InfoField label="Board" value={student.boardPreferred || "-"} />
                                            <InfoField label="City" value={student.city || "-"} />
                                            <InfoField label="Gender" value={student.gender || "-"} />
                                            <InfoField label="Batch Size Preference" value={student.batchSizePreference || "-"} />
                                        </Stack>
                                    </Paper>

                                    <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                        <Group gap={6} mb="sm">
                                            <IconRotateClockwise2 size={14} className="text-[var(--text-muted)]" />
                                            <Text size="xs" fw={700} c="dimmed" tt="uppercase">Demo Trials</Text>
                                        </Group>
                                        <Stack gap="sm">
                                            <InfoField label="Used" value={`${student.demoTrialsUsed} of ${student.demoTrialLimit}`} />
                                        </Stack>
                                    </Paper>

                                    <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Parent Contact</Text>
                                        <Stack gap="sm">
                                            <InfoField label="Parent Name" value={student.parentName || "-"} />
                                            <InfoField label="Parent Phone" value={student.parentPhone || "-"} />
                                        </Stack>
                                    </Paper>

                                    {student.notes && (
                                        <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                            <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Notes</Text>
                                            <Text size="sm">{student.notes}</Text>
                                        </Paper>
                                    )}
                                </Stack>

                                <Stack gap="lg">
                                    <Paper withBorder p="lg" radius="lg" style={{ borderColor: c.border }}>
                                        <Group gap={6} mb="md">
                                            <IconSchool size={14} className="text-[var(--text-muted)]" />
                                            <Text size="xs" fw={700} c="dimmed" tt="uppercase">Batches ({student.batches.length})</Text>
                                        </Group>
                                        {student.batches.length === 0 ? (
                                            <Text size="sm" c="dimmed">Not enrolled in any batch yet.</Text>
                                        ) : (
                                            <Stack gap={8}>
                                                {student.batches.map((b) => (
                                                    <Group key={b.id} justify="space-between" p={10} className="rounded-lg" style={{ backgroundColor: "var(--surface)" }}>
                                                        <div>
                                                            <Text size="sm" fw={600}>{b.subject} - {b.grade}</Text>
                                                            <Text size="xs" c="dimmed">{b.teacherName} · {b.name}</Text>
                                                        </div>
                                                        <Group gap={6}>
                                                            {b.isDemo && <Badge size="xs" variant="filled" color="grape">Demo</Badge>}
                                                            <Badge size="xs" variant="light" color={b.approved ? "teal" : "yellow"}>
                                                                {b.approved ? "Approved" : "Pending"}
                                                            </Badge>
                                                        </Group>
                                                    </Group>
                                                ))}
                                            </Stack>
                                        )}
                                    </Paper>

                                    <Paper withBorder p="lg" radius="lg" style={{ borderColor: c.border }}>
                                        <Group gap={6} mb="md" justify="space-between">
                                            <Group gap={6}>
                                                <IconReceipt2 size={14} className="text-[var(--text-muted)]" />
                                                <Text size="xs" fw={700} c="dimmed" tt="uppercase">Payments ({student.payments.length})</Text>
                                            </Group>
                                            <Text size="sm" fw={700}>Total Paid: ₹{student.totalPaid}</Text>
                                        </Group>
                                        {student.payments.length === 0 ? (
                                            <Text size="sm" c="dimmed">No payments recorded.</Text>
                                        ) : (
                                            <Stack gap={6}>
                                                {student.payments.slice(0, 8).map((p) => (
                                                    <Group key={p.id} justify="space-between">
                                                        <Text size="xs" c="dimmed">
                                                            {new Date(p.paidAt || p.createdAt).toLocaleDateString()}
                                                        </Text>
                                                        <Badge size="xs" variant="light" color={p.status === "paid" ? "teal" : p.status === "failed" ? "red" : "gray"}>
                                                            {p.status}
                                                        </Badge>
                                                        <Text size="xs" fw={600}>₹{p.amount}</Text>
                                                    </Group>
                                                ))}
                                            </Stack>
                                        )}
                                    </Paper>
                                </Stack>
                            </div>
                        ) : (
                            form && (
                                <Stack gap="sm" maw={640}>
                                    <TextInput label="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.currentTarget.value })} />
                                    <Group grow>
                                        <TextInput label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.currentTarget.value })} />
                                        <TextInput label="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.currentTarget.value })} />
                                    </Group>
                                    <Group grow>
                                        <TextInput label="Grade" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.currentTarget.value })} />
                                        <TextInput label="Board" value={form.boardPreferred} onChange={(e) => setForm({ ...form, boardPreferred: e.currentTarget.value })} />
                                    </Group>
                                    <Group grow>
                                        <TextInput label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.currentTarget.value })} />
                                        <TextInput label="Gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.currentTarget.value })} />
                                    </Group>
                                    <Group grow>
                                        <TextInput label="Parent name" value={form.parentName} onChange={(e) => setForm({ ...form, parentName: e.currentTarget.value })} />
                                        <TextInput label="Parent phone" value={form.parentPhone} onChange={(e) => setForm({ ...form, parentPhone: e.currentTarget.value })} />
                                    </Group>
                                    <Switch
                                        label="Flexible with timing"
                                        description="Skip schedule-conflict warnings for this student when allocating them to a batch - they've said they can accommodate overlapping demand."
                                        checked={form.flexibleHours}
                                        onChange={(e) => setForm({ ...form, flexibleHours: e.currentTarget.checked })}
                                    />
                                    <NumberInput
                                        label="Demo trial limit"
                                        description={`Free demos this student may book in total (currently used: ${student?.demoTrialsUsed ?? 0}). Raise it to give them another shot.`}
                                        min={0}
                                        value={form.demoTrialLimit}
                                        onChange={(v) => setForm({ ...form, demoTrialLimit: typeof v === "number" ? v : 0 })}
                                    />
                                </Stack>
                            )
                        )}
                    </div>

                    {/* Fixed footer */}
                    <Group justify="space-between" style={{ flexShrink: 0, padding: "16px 32px", borderTop: `1px solid ${c.border}` }}>
                        {!editing ? (
                            <>
                                <Button
                                    variant="light"
                                    leftSection={<IconMessageCircle size={16} />}
                                    onClick={() => router.push(`/chat?newId=${student.id}`)}
                                >
                                    Message
                                </Button>
                                <Button leftSection={<IconEdit size={16} />} color="var(--primary)" onClick={() => setEditing(true)}>
                                    Edit
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button variant="light" color="gray" leftSection={<IconX size={16} />} onClick={() => setEditing(false)} disabled={saving}>
                                    Cancel
                                </Button>
                                <Button leftSection={<IconCheck size={16} />} color="var(--primary)" loading={saving} onClick={handleSave}>
                                    Save Changes
                                </Button>
                            </>
                        )}
                    </Group>
                </>
            )}
        </Modal>
    );
}
