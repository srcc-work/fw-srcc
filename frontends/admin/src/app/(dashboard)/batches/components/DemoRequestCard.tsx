"use client";
import { Text, Button, Paper, Badge, Group, Stack, Avatar } from "@mantine/core";
import { DemoRequest } from "../types";
import { radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

interface DemoRequestCardProps {
    request: DemoRequest;
    onCreateBatch: (prefill: { studentId: string; requestId?: string; subjects?: string[]; grade?: string; board?: string; isDemo: boolean; studentName?: string; demoTimeSlot?: string | null }) => void;
    onReject: (request: DemoRequest) => void;
}

const statusColors: Record<string, string> = {
    pending: "var(--warning)",
    assigned: "var(--success)",
    no_match: "var(--danger)",
};

export function DemoRequestCard({ request, onCreateBatch, onReject }: DemoRequestCardProps) {
    return (
        <Paper
            withBorder
            p="lg"
            radius={radii.lg}
            shadow="xs"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}
        >
            <Group justify="space-between" mb="md" align="flex-start">
                <Group gap="sm">
                    <Avatar radius="xl" color="var(--primary)" size="md">
                        {(request.officialName || request.studentName || "?")[0].toUpperCase()}
                    </Avatar>
                    <div>
                        <Group gap={6} mb={2}>
                            <Text fw={600} style={{ color: "var(--text-primary)" }}>
                                {request.officialName || request.studentName}
                            </Text>
                            <Badge variant="outline" size="xs" color="gray" style={{ fontFamily: "monospace" }}>
                                {shortId(request.studentId)}
                            </Badge>
                            <Badge variant="filled" size="xs" color="ocean">
                                Demo
                            </Badge>
                        </Group>
                        <Text size="xs" style={{ color: "var(--text-muted)" }}>
                            {request.studentEmail}{request.officialPhone ? ` · ${request.officialPhone}` : ""}
                        </Text>
                        <Group gap={6} mt={4}>
                            <Badge variant="outline" size="sm" color="gray">{request.grade}</Badge>
                            {request.boardPreferred && <Badge variant="outline" size="sm" color="gray">{request.boardPreferred}</Badge>}
                            {request.gender && <Badge variant="outline" size="sm" color="gray">{request.gender}</Badge>}
                            {request.city && <Badge variant="outline" size="sm" color="gray">{request.city}</Badge>}
                            {request.batchSizePreference && (
                                <Badge variant="light" size="sm" color="ocean">wants {request.batchSizePreference}</Badge>
                            )}
                            {request.demoTimeSlot && <Badge variant="light" size="sm" color="ocean">demo: {request.demoTimeSlot}</Badge>}
                        </Group>
                    </div>
                </Group>

                <Group gap="sm">
                    <Badge color={statusColors[request.status] || "gray"} variant="light" radius="xl" size="md">
                        {request.status.replace("_", " ")}
                    </Badge>
                    {request.status === "pending" && (
                        <Button
                            size="xs"
                            color="red"
                            variant="light"
                            radius={radii.md}
                            onClick={() => onReject(request)}
                        >
                            Reject
                        </Button>
                    )}
                    {request.status !== "assigned" && (
                        <Button
                            size="xs"
                            color="var(--primary)"
                            radius={radii.md}
                            onClick={() =>
                                onCreateBatch({
                                    studentId: request.studentId,
                                    requestId: request.id,
                                    subjects: request.subjects,
                                    grade: request.grade,
                                    board: request.boardPreferred || undefined,
                                    isDemo: true,
                                    studentName: request.officialName || request.studentName,
                                    demoTimeSlot: request.demoTimeSlot,
                                })
                            }
                        >
                            Allocate Demo
                        </Button>
                    )}
                </Group>
            </Group>

            {(request.parentName || request.parentPhone) && (
                <Text size="xs" mb="sm" style={{ color: "var(--text-muted)" }}>
                    Parent: {request.parentName || "-"}{request.parentPhone ? ` · ${request.parentPhone}` : ""}
                </Text>
            )}

            {request.notes && (
                <Text size="xs" mb="sm" fs="italic" style={{ color: "var(--text-muted)" }}>
                    &quot;{request.notes}&quot;
                </Text>
            )}

            {request.subjects.length > 0 && (
                <Group gap={6}>
                    {request.subjects.map((subject) => (
                        <Badge key={subject} variant="filled" color="var(--primary)" size="sm" radius="sm">
                            {subject}
                        </Badge>
                    ))}
                </Group>
            )}
        </Paper>
    );
}
