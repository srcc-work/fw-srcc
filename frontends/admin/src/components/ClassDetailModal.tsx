"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal, Table, Badge, Text, Loader, Center, Stack, Group, Button, Divider } from "@mantine/core";
import { IconEye, IconCalendarTime, IconUser } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";

interface AttendanceRow {
    userId: string;
    fullName: string;
    role: string | null;
    totalSeconds: number;
    percentage: number;
    status: "PRESENT" | "PARTIAL" | "ABSENT";
}

const STATUS_COLOR: Record<AttendanceRow["status"], string> = {
    PRESENT: "teal",
    PARTIAL: "yellow",
    ABSENT: "red",
};

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

export interface DetailClass {
    id: string;
    title: string;
    scheduledFor: string;
    duration: number;
    status: "PENDING" | "APPROVED" | "ACTIVE" | "COMPLETED";
    teacherId: string;
    teacherName: string | null;
    batchName: string | null;
    subject: string | null;
    grade?: string | null;
    isEvaluation?: boolean;
}

const statusColors: Record<string, string> = {
    PENDING: "gray",
    APPROVED: "ocean",
    ACTIVE: "teal",
    COMPLETED: "cyan",
};

// Mirrors the backend gate in scheduling-service's adminObserveRoom exactly:
// an admin can only walk into the LiveKit room once a real teacher has
// started it (status ACTIVE), or for evaluation classes (no assigned
// teacher runs those from a dashboard, so admin is allowed to start/join
// them directly while still scheduled and not expired).
export function canObserverJoin(
    c: Pick<DetailClass, "status" | "isEvaluation" | "scheduledFor" | "duration">,
) {
    if (c.status === "ACTIVE") return true;
    if (c.isEvaluation && (c.status === "APPROVED" || c.status === "PENDING")) {
        const scheduledEnd = new Date(new Date(c.scheduledFor).getTime() + c.duration * 60000);
        return scheduledEnd > new Date();
    }
    return false;
}

/**
 * Single "click a class" modal for the admin schedule: always shows class
 * info, adds a Join button only when canObserverJoin allows it, and merges
 * in the completed-class attendance report (previously a separate
 * ClassReportModal) so there's one place to look regardless of status.
 */
export function ClassDetailModal({
    opened,
    onClose,
    entry,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    entry: DetailClass | null;
    token: string;
}) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<AttendanceRow[]>([]);
    const [durationMinutes, setDurationMinutes] = useState<number | null>(null);

    const isCompleted = entry?.status === "COMPLETED";

    useEffect(() => {
        if (!opened || !entry || entry.status !== "COMPLETED") {
            setRows([]);
            setDurationMinutes(null);
            return;
        }
        setLoading(true);
        apiFetch(`/classes/${entry.id}/attendance`, token)
            .then((data) => {
                setRows(data.attendance || []);
                setDurationMinutes(data.classDurationMinutes ?? null);
            })
            .catch(() => setRows([]))
            .finally(() => setLoading(false));
    }, [opened, entry, token]);

    if (!entry) return null;

    const canJoin = canObserverJoin(entry);

    return (
        <Modal opened={opened} onClose={onClose} title={<Text fw={700}>{entry.title}</Text>} size="lg" centered radius="md">
            <Stack gap="xs" mb="md">
                <Group gap={6}>
                    <Badge color={statusColors[entry.status] || "gray"} variant="light">
                        {entry.status}
                    </Badge>
                    {entry.isEvaluation && (
                        <Badge color="grape" variant="light">
                            Evaluation
                        </Badge>
                    )}
                </Group>
                <Group gap={6}>
                    <IconUser size={14} className="text-[var(--text-muted)]" />
                    <Text size="sm">
                        {entry.teacherName || "Unassigned"}{" "}
                        <Text span size="xs" c="dimmed" ff="monospace">
                            [{shortId(entry.teacherId)}]
                        </Text>
                    </Text>
                </Group>
                {(entry.batchName || entry.subject || entry.grade) && (
                    <Group gap={6}>
                        {entry.batchName && (
                            <Badge size="sm" variant="light" color="cyan">
                                {entry.batchName}
                            </Badge>
                        )}
                        {entry.subject && <Badge size="sm" variant="light">{entry.subject}</Badge>}
                        {entry.grade && (
                            <Badge size="sm" variant="outline" color="gray">
                                {entry.grade}
                            </Badge>
                        )}
                    </Group>
                )}
                <Group gap={6}>
                    <IconCalendarTime size={14} className="text-[var(--text-muted)]" />
                    <Text size="sm" c="dimmed">
                        {new Date(entry.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                        {entry.duration}min
                    </Text>
                </Group>
            </Stack>

            {canJoin && (
                <Button
                    fullWidth
                    mb="md"
                    color={entry.status === "ACTIVE" ? "teal" : "ocean"}
                    leftSection={<IconEye size={14} />}
                    onClick={() => router.push(`/classroom/${entry.id}?title=${encodeURIComponent(entry.title)}`)}
                >
                    Join as Observer
                </Button>
            )}
            {!canJoin && !isCompleted && (
                <Text size="xs" c="dimmed" mb="md">
                    {entry.isEvaluation
                        ? "This evaluation class hasn't started yet or has expired."
                        : "Only the assigned teacher can start this class from their own dashboard — it'll be joinable here once live."}
                </Text>
            )}

            {isCompleted && <Divider mb="md" label="Attendance" labelPosition="center" />}
            {isCompleted &&
                (loading ? (
                    <Center py="xl">
                        <Loader color="ocean" />
                    </Center>
                ) : rows.length === 0 ? (
                    <Stack align="center" py="xl" gap={4}>
                        <Text c="dimmed" size="sm">
                            No attendance data recorded for this class.
                        </Text>
                    </Stack>
                ) : (
                    <>
                        {durationMinutes != null && (
                            <Text size="sm" c="dimmed" mb="sm">
                                Scheduled duration: {durationMinutes} min
                            </Text>
                        )}
                        <Table verticalSpacing="xs" highlightOnHover>
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>Name</Table.Th>
                                    <Table.Th>Role</Table.Th>
                                    <Table.Th>Time in class</Table.Th>
                                    <Table.Th>%</Table.Th>
                                    <Table.Th>Status</Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {rows.map((r) => (
                                    <Table.Tr key={r.userId}>
                                        <Table.Td>
                                            {r.fullName}{" "}
                                            <Text span size="xs" c="dimmed" ff="monospace">
                                                [{shortId(r.userId)}]
                                            </Text>
                                        </Table.Td>
                                        <Table.Td className="capitalize">{r.role || "-"}</Table.Td>
                                        <Table.Td>{formatDuration(r.totalSeconds)}</Table.Td>
                                        <Table.Td>{r.percentage}%</Table.Td>
                                        <Table.Td>
                                            <Badge color={STATUS_COLOR[r.status]} variant="light" size="sm">
                                                {r.status}
                                            </Badge>
                                        </Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </>
                ))}
        </Modal>
    );
}
