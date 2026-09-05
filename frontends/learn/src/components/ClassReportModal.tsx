"use client";

import { useEffect, useState } from "react";
import { Modal, Badge, Text, Loader, Center, Stack, Group, RingProgress } from "@mantine/core";
import { IconUserCheck } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";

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

const STATUS_LABEL: Record<AttendanceRow["status"], string> = {
    PRESENT: "Present",
    PARTIAL: "Partial Attendance",
    ABSENT: "Absent",
};

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
}

/**
 * Student-facing "My Attendance" view for a completed class — the same
 * `/classes/:classId/attendance` endpoint used by host's ClassReportModal,
 * but the backend already scopes non-owner/admin callers to just their own
 * row, so this renders a single-row personal summary instead of a roster
 * table.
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
    const [row, setRow] = useState<AttendanceRow | null>(null);
    const [durationMinutes, setDurationMinutes] = useState<number | null>(null);

    useEffect(() => {
        if (!opened || !classId) return;
        setLoading(true);
        apiFetch(`/classes/${classId}/attendance`, token)
            .then((data) => {
                setRow(data.attendance?.[0] || null);
                setDurationMinutes(data.classDurationMinutes ?? null);
            })
            .catch(() => setRow(null))
            .finally(() => setLoading(false));
    }, [opened, classId, token]);

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <Group gap={8}>
                    <IconUserCheck size={18} />
                    <Text fw={700}>My Attendance{classTitle ? ` - ${classTitle}` : ""}</Text>
                </Group>
            }
            size="md"
            centered
            radius="md"
        >
            {loading ? (
                <Center py="xl">
                    <Loader color="ocean" />
                </Center>
            ) : !row ? (
                <Stack align="center" py="xl" gap={4}>
                    <Text c="dimmed" size="sm">
                        No attendance recorded for this class yet.
                    </Text>
                </Stack>
            ) : (
                <Stack align="center" py="md" gap="sm">
                    <RingProgress
                        size={120}
                        thickness={10}
                        roundCaps
                        sections={[{ value: row.percentage, color: STATUS_COLOR[row.status] }]}
                        label={
                            <Text ta="center" fw={700} size="lg">
                                {row.percentage}%
                            </Text>
                        }
                    />
                    <Badge color={STATUS_COLOR[row.status]} variant="light" size="lg">
                        {STATUS_LABEL[row.status]}
                    </Badge>
                    <Text size="sm" c="dimmed">
                        You were present for {formatDuration(row.totalSeconds)}
                        {durationMinutes != null ? ` of ${durationMinutes} min scheduled` : ""}
                    </Text>
                </Stack>
            )}
        </Modal>
    );
}
