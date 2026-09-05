"use client";

import { useEffect, useState } from "react";
import { Modal, Table, Badge, Text, Loader, Center, Stack, Group } from "@mantine/core";
import { IconUserCheck } from "@tabler/icons-react";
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

/**
 * Class report: per-student attendance (Present >80%, Partial 40-80%,
 * Absent <40% of the class's scheduled duration) — reads the Phase 7
 * attendance endpoint. Shown for completed classes from the schedule list.
 */
export function ClassReportModal({
    opened,
    onClose,
    classId,
    classTitle,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    classId: string | null;
    classTitle?: string;
    token: string;
}) {
    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<AttendanceRow[]>([]);
    const [durationMinutes, setDurationMinutes] = useState<number | null>(null);

    useEffect(() => {
        if (!opened || !classId) return;
        setLoading(true);
        apiFetch(`/classes/${classId}/attendance`, token)
            .then((data) => {
                setRows(data.attendance || []);
                setDurationMinutes(data.classDurationMinutes ?? null);
            })
            .catch(() => setRows([]))
            .finally(() => setLoading(false));
    }, [opened, classId, token]);

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <Group gap={8}>
                    <IconUserCheck size={18} />
                    <Text fw={700}>Class Report{classTitle ? ` - ${classTitle}` : ""}</Text>
                </Group>
            }
            size="lg"
            centered
            radius="md"
        >
            {loading ? (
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
                                        <Text span size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>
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
            )}
        </Modal>
    );
}
