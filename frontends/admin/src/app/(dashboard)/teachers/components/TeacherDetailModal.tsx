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
    Textarea,
    NumberInput,
    TagsInput,
    SimpleGrid,
    Paper,
    Tooltip,
    Switch,
    useMantineColorScheme,
} from "@mantine/core";
import { IconEdit, IconCheck, IconX, IconMessageCircle, IconCircleCheck, IconSchool } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { useRouter } from "next/navigation";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { colors, radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface TeacherDetail {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    phone: string | null;
    location: string | null;
    preferredLanguage: string | null;
    qualification: string | null;
    yearsExperience: number | null;
    subjectsTaught: string[];
    bio: string | null;
    verified: boolean;
    flexibleHours: boolean;
    isBanned: boolean;
    suspendedUntil: string | null;
    batches: {
        id: string;
        name: string;
        subject: string;
        grade: string;
        monthlyPrice: number | null;
        approved: boolean;
        studentCount: number;
        isDemo: boolean;
    }[];
    totalStudents: number;
    activeBatchCount: number;
}

interface EditForm {
    fullName: string;
    phone: string;
    location: string;
    preferredLanguage: string;
    qualification: string;
    yearsExperience: number | "";
    subjectsTaught: string[];
    bio: string;
    flexibleHours: boolean;
}

function InfoField({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <Text size="xs" c="dimmed" tt="uppercase" fw={700} mb={2}>{label}</Text>
            <Text size="sm" fw={500}>{value}</Text>
        </div>
    );
}

export function TeacherDetailModal({
    opened,
    onClose,
    token,
    teacherId,
    startInEditMode,
    onSaved,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    teacherId: string | null;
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
        opened && token && teacherId ? [`/admin/teachers/${teacherId}`, token] : null,
        swrFetcher,
    );
    const teacher: TeacherDetail | null = data?.teacher || null;

    useEffect(() => {
        if (opened) setEditing(!!startInEditMode);
    }, [opened, startInEditMode, teacherId]);

    useEffect(() => {
        if (teacher) {
            setForm({
                fullName: teacher.fullName,
                phone: teacher.phone || "",
                location: teacher.location || "",
                preferredLanguage: teacher.preferredLanguage || "",
                qualification: teacher.qualification || "",
                yearsExperience: teacher.yearsExperience ?? "",
                subjectsTaught: teacher.subjectsTaught,
                bio: teacher.bio || "",
                flexibleHours: teacher.flexibleHours,
            });
        }
    }, [teacher]);

    const handleSave = async () => {
        if (!teacherId || !form) return;
        if (form.phone.trim() && !isValidIndianPhone(form.phone)) {
            notifications.show({ title: "Invalid phone number", message: "Enter a valid 10-digit mobile number (e.g. 98765 43210).", color: "red" });
            return;
        }
        setSaving(true);
        try {
            await apiFetch(`/admin/teachers/${teacherId}`, token, {
                method: "PATCH",
                body: JSON.stringify({
                    fullName: form.fullName,
                    phone: form.phone || null,
                    location: form.location || null,
                    preferredLanguage: form.preferredLanguage || null,
                    qualification: form.qualification || null,
                    yearsExperience: form.yearsExperience === "" ? null : form.yearsExperience,
                    subjectsTaught: form.subjectsTaught,
                    bio: form.bio || null,
                    flexibleHours: form.flexibleHours,
                }),
            });
            notifications.show({ title: "Saved", message: "Teacher profile updated.", color: "teal" });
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

            {!isLoading && teacher && (
                <>
                    {/* Fixed header — identity block never scrolls out of view. */}
                    <div style={{ flexShrink: 0, padding: "24px 32px", borderBottom: `1px solid ${c.border}` }}>
                        <Group align="center" wrap="nowrap">
                            <Avatar src={teacher.avatarUrl} radius={72} size={72} color="ocean">
                                {teacher.fullName?.[0]?.toUpperCase()}
                            </Avatar>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <Group gap={8} align="center">
                                    <Text fw={800} size="xl" truncate>{teacher.fullName}</Text>
                                    {teacher.verified && (
                                        <Tooltip label="Verified teacher">
                                            <IconCircleCheck size={18} color="var(--mantine-color-teal-6)" />
                                        </Tooltip>
                                    )}
                                </Group>
                                <Text size="sm" c="dimmed" truncate>{teacher.email}</Text>
                                <Group gap={6} mt={8} wrap="nowrap" style={{ overflowX: "auto", paddingBottom: 2 }}>
                                    <Badge variant="outline" color="gray" size="sm" style={{ fontFamily: "monospace", flexShrink: 0 }}>ID {shortId(teacher.id)}</Badge>
                                    <AccountStatusBadge isBanned={teacher.isBanned} suspendedUntil={teacher.suspendedUntil} />
                                    {teacher.flexibleHours && <Badge variant="light" color="teal" size="sm" style={{ flexShrink: 0 }}>Flexible timing</Badge>}
                                    {teacher.subjectsTaught.map((s) => (
                                        <Badge key={s} variant="light" color="ocean" size="sm" style={{ flexShrink: 0 }}>{s}</Badge>
                                    ))}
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
                                            <InfoField label="Phone" value={teacher.phone || "-"} />
                                            <InfoField label="Location" value={teacher.location || "-"} />
                                            <InfoField label="Preferred Language" value={teacher.preferredLanguage || "-"} />
                                            <InfoField label="Qualification" value={teacher.qualification || "-"} />
                                            <InfoField label="Experience" value={teacher.yearsExperience !== null ? `${teacher.yearsExperience} years` : "-"} />
                                            <InfoField label="Total Students" value={String(teacher.totalStudents)} />
                                        </Stack>
                                    </Paper>

                                    {teacher.bio && (
                                        <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                            <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Bio</Text>
                                            <Text size="sm">{teacher.bio}</Text>
                                        </Paper>
                                    )}
                                </Stack>

                                <Paper withBorder p="lg" radius="lg" style={{ borderColor: c.border }}>
                                    <Group gap={6} mb="md">
                                        <IconSchool size={14} className="text-[var(--text-muted)]" />
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase">Batches ({teacher.batches.length})</Text>
                                    </Group>
                                    {teacher.batches.length === 0 ? (
                                        <Text size="sm" c="dimmed">No batches assigned yet.</Text>
                                    ) : (
                                        <Stack gap={8}>
                                            {teacher.batches.map((b) => (
                                                <Group key={b.id} justify="space-between" p={10} className="rounded-lg" style={{ backgroundColor: "var(--surface)" }}>
                                                    <div>
                                                        <Text size="sm" fw={600}>{b.subject} - {b.grade}</Text>
                                                        <Text size="xs" c="dimmed">{b.name}</Text>
                                                    </div>
                                                    <Group gap={6}>
                                                        {b.isDemo && <Badge size="xs" variant="filled" color="grape">Demo</Badge>}
                                                        <Badge size="xs" variant="light" color={b.approved ? "teal" : "yellow"}>
                                                            {b.approved ? "Approved" : "Pending"}
                                                        </Badge>
                                                        <Text size="xs" c="dimmed">{b.studentCount} students</Text>
                                                    </Group>
                                                </Group>
                                            ))}
                                        </Stack>
                                    )}
                                </Paper>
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
                                        <TextInput label="Preferred language" value={form.preferredLanguage} onChange={(e) => setForm({ ...form, preferredLanguage: e.currentTarget.value })} />
                                        <TextInput label="Qualification" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.currentTarget.value })} />
                                    </Group>
                                    <NumberInput
                                        label="Years of experience"
                                        min={0}
                                        value={form.yearsExperience}
                                        onChange={(v) => setForm({ ...form, yearsExperience: v === "" ? "" : Number(v) })}
                                    />
                                    <TagsInput
                                        label="Subjects taught"
                                        value={form.subjectsTaught}
                                        onChange={(v) => setForm({ ...form, subjectsTaught: v })}
                                        placeholder="Type a subject and press Enter"
                                    />
                                    <Textarea label="Bio" minRows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.currentTarget.value })} />
                                    <Switch
                                        label="Flexible with timing"
                                        description="Skip schedule-conflict warnings for this teacher when creating/approving batches - they've said they can accommodate overlapping demand."
                                        checked={form.flexibleHours}
                                        onChange={(e) => setForm({ ...form, flexibleHours: e.currentTarget.checked })}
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
                                    onClick={() => router.push(`/chat?newId=${teacher.id}`)}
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
