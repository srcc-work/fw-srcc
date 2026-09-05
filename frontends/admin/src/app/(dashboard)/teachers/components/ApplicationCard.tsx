"use client";
import { useState } from "react";
import {
    Text,
    Button,
    Paper,
    Badge,
    Group,
    Stack,
    Avatar,
    Box,
    TextInput,
    ActionIcon,
    Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconX, IconCopy, IconLink, IconRefresh } from "@tabler/icons-react";
import { TeacherApplication } from "../types";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

interface ApplicationCardProps {
    application: TeacherApplication;
    token: string;
    onMutate: () => void;
}

const statusColors: Record<string, string> = {
    NEW: "var(--warning)",
    APPROVED: "var(--success)",
    REJECTED: "var(--danger)",
};

function timeAgo(iso: string): string {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days <= 0) return "Applied today";
    if (days === 1) return "Applied yesterday";
    return `Applied ${days} days ago`;
}

// Hour-granularity version for the invite link -- "days ago" isn't precise
// enough to tell an admin whether a just-sent link is still fresh or one
// from last week, and approvedAt gets stamped fresh on every resend too
// (same column, no separate "last sent" field needed).
function sentAgo(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

export function ApplicationCard({ application, token, onMutate }: ApplicationCardProps) {
    const [saving, setSaving] = useState(false);
    const [link, setLink] = useState<string | null>(application.inviteLink);
    const [approvedAt, setApprovedAt] = useState<string | null>(application.approvedAt);

    const copyLink = (value: string) => {
        navigator.clipboard.writeText(value);
        notifications.show({ title: "Copied", message: "Link copied to clipboard.", color: "teal" });
    };

    const [resendModalOpen, setResendModalOpen] = useState(false);
    
    // Evaluation batch state
    const [evalModalOpen, setEvalModalOpen] = useState(false);
    
    // Initialize to tomorrow at 10 AM local time for convenience
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);
    const initialDate = new Date(tomorrow.getTime() - (tomorrow.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
    
    const [evalDate, setEvalDate] = useState(initialDate);
    const [evalDuration, setEvalDuration] = useState("60");

    const handleCreateEvaluation = async () => {
        setSaving(true);
        try {
            await apiFetch(`/admin/teacher-applications/${application.id}/evaluation-batch`, token, {
                method: "POST",
                body: JSON.stringify({
                    scheduledFor: new Date(evalDate).toISOString(),
                    durationMinutes: parseInt(evalDuration, 10)
                })
            });
            notifications.show({
                title: "Evaluation Scheduled",
                message: "Evaluation batch has been created and an email with the link has been sent to the applicant.",
                color: "teal",
                icon: <IconCheck size={16} />,
            });
            onMutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
            setEvalModalOpen(false);
        }
    };

    // Same endpoint for the first approval and every later resend --
    // approveTeacherApplication already branches on whether a user exists
    // for this email and just regenerates a fresh recovery link + re-stamps
    // approvedAt when it does, without recreating the account.
    const handleApprove = async () => {
        setSaving(true);
        try {
            const res = await apiFetch(`/admin/teacher-applications/${application.id}/approve`, token, {
                method: "POST",
            });
            setLink(res.application?.link || res.application?.inviteLink || null);
            setApprovedAt(res.application?.approvedAt || new Date().toISOString());
            notifications.show({
                title: application.status === "APPROVED" ? "Link resent" : "Application approved",
                message: "A password-set email has been sent to the teacher. A backup link is also available below in case it doesn't arrive.",
                color: "teal",
                icon: <IconCheck size={16} />,
                autoClose: 8000,
            });
            onMutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
            setResendModalOpen(false);
        }
    };

    const handleReject = async () => {
        setSaving(true);
        try {
            await apiFetch(`/admin/teacher-applications/${application.id}/reject`, token, {
                method: "POST",
            });
            notifications.show({ title: "Application rejected", message: "", color: "gray" });
            onMutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Paper
            withBorder
            p="lg"
            radius={radii.lg}
            shadow="xs"
            h="100%"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)", display: "flex", flexDirection: "column" }}
        >
            <Group justify="space-between" mb="sm" align="flex-start" wrap="nowrap">
                <Group gap="sm" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                    <Avatar radius="xl" color="var(--primary)" size="md">
                        {application.fullName[0]?.toUpperCase()}
                    </Avatar>
                    <div style={{ minWidth: 0 }}>
                        <Group gap={6} align="center" wrap="wrap">
                            <Text fw={600} style={{ color: "var(--text-primary)" }}>
                                {application.fullName}
                            </Text>
                            <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace" }}>
                                ID {shortId(application.id)}
                            </Badge>
                        </Group>
                        <Text size="xs" style={{ color: "var(--text-muted)" }}>
                            {application.email} · {application.contact}
                        </Text>
                    </div>
                </Group>

                <Stack gap={2} align="flex-end" style={{ flexShrink: 0 }}>
                    <Badge color={statusColors[application.status] || "gray"} variant="light" radius="xl" size="md">
                        {application.status}
                    </Badge>
                    <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>{timeAgo(application.createdAt)}</Text>
                </Stack>
            </Group>

            <Group gap={6} mb="sm" wrap="wrap">
                {application.qualification.map((q) => (
                    <Badge key={q} variant="outline" size="sm" color="gray">
                        {q}
                    </Badge>
                ))}
                {application.gradeRange.map((g) => (
                    <Badge key={g} variant="outline" size="sm" color="cyan">
                        {g}
                    </Badge>
                ))}
                {application.city && (
                    <Badge variant="outline" size="sm" color="gray">
                        {application.city}
                    </Badge>
                )}
                {application.teachingExperience && (
                    <Badge variant="outline" size="sm" color="gray">
                        {application.teachingExperience} exp.
                    </Badge>
                )}
                {application.flexibleHours && (
                    <Badge variant="light" size="sm" color="ocean">
                        Flexible hours
                    </Badge>
                )}
            </Group>

            {application.subjects.length > 0 && (
                <Group gap={6} mb="sm" wrap="wrap">
                    {application.subjects.map((s) => (
                        <Badge key={s} variant="filled" color="var(--primary)" size="sm" radius="sm">
                            {s}
                        </Badge>
                    ))}
                </Group>
            )}

            <Group gap="xl" mb="sm" wrap="wrap">
                {application.boards.length > 0 && (
                    <Box>
                        <Text size="xs" fw={600} tt="uppercase" style={{ color: "var(--text-muted)" }}>Boards</Text>
                        <Text size="sm">{application.boards.join(", ")}</Text>
                    </Box>
                )}
                {application.medium.length > 0 && (
                    <Box>
                        <Text size="xs" fw={600} tt="uppercase" style={{ color: "var(--text-muted)" }}>Medium</Text>
                        <Text size="sm">{application.medium.join(", ")}</Text>
                    </Box>
                )}
                {application.language.length > 0 && (
                    <Box>
                        <Text size="xs" fw={600} tt="uppercase" style={{ color: "var(--text-muted)" }}>Language</Text>
                        <Text size="sm">{application.language.join(", ")}</Text>
                    </Box>
                )}
                {application.preferredTimeSlots.length > 0 && (
                    <Box>
                        <Text size="xs" fw={600} tt="uppercase" style={{ color: "var(--text-muted)" }}>Preferred slots</Text>
                        <Text size="sm">{application.preferredTimeSlots.join(", ")}</Text>
                    </Box>
                )}
            </Group>

            {application.address && (
                <Text size="xs" fs="italic" style={{ color: "var(--text-muted)" }}>
                    {application.address}
                </Text>
            )}

            {application.status === "APPROVED" && link && (
                <Paper mt="md" p="sm" radius={radii.md} style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)" }}>
                    <Group gap="xs" mb={4} justify="space-between">
                        <Group gap="xs">
                            <IconLink size={14} color="var(--primary)" />
                            <Text size="xs" fw={600} style={{ color: "var(--text-muted)" }}>
                                Password-set link (backup - in case the email doesn&apos;t arrive)
                            </Text>
                        </Group>
                        {approvedAt && (
                            <Text size="xs" c="dimmed">
                                Last sent {sentAgo(approvedAt)}
                            </Text>
                        )}
                    </Group>
                    <Group gap="xs" wrap="nowrap">
                        <TextInput value={link} readOnly size="xs" style={{ flex: 1 }} />
                        <Tooltip label="Copy link">
                            <ActionIcon variant="light" color="var(--primary)" onClick={() => copyLink(link)}>
                                <IconCopy size={16} />
                            </ActionIcon>
                        </Tooltip>
                    </Group>
                </Paper>
            )}

            <div style={{ marginTop: "auto", paddingTop: 16 }}>
                {application.status === "NEW" && !application.evaluationBatch && (
                    <Stack gap="md">
                        <Button fullWidth color="var(--primary)" variant="light" onClick={() => setEvalModalOpen(true)}>
                            Create Evaluation Batch
                        </Button>
                        <Group grow gap="md">
                            <Button color="var(--danger)" variant="light" onClick={handleReject} loading={saving}>
                                Reject
                            </Button>
                            <Button color="var(--primary)" radius={radii.md} onClick={handleApprove} loading={saving}>
                                Approve
                            </Button>
                        </Group>
                    </Stack>
                )}
                {application.status === "NEW" && application.evaluationBatch && (
                    <Stack gap="sm">
                        <Paper p="sm" radius={radii.md} style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)" }}>
                            <Group justify="space-between" mb="xs">
                                <Text size="sm" fw={500}>Evaluation Scheduled</Text>
                                {application.evaluationClass && (
                                    <Button
                                        size="xs"
                                        variant="light"
                                        color="ocean"
                                        component="a"
                                        href={`/classroom/${application.evaluationClass.id}?title=${encodeURIComponent(application.evaluationClass.title)}`}
                                    >
                                        Join Class
                                    </Button>
                                )}
                            </Group>
                            <Text size="xs" c="dimmed">
                                {new Date(application.evaluationBatch.startDate).toLocaleString()}
                            </Text>
                        </Paper>
                        <Group grow gap="md">
                            <Button color="var(--danger)" variant="light" onClick={handleReject} loading={saving}>
                                Reject
                            </Button>
                            <Button color="var(--primary)" radius={radii.md} onClick={handleApprove} loading={saving}>
                                Approve
                            </Button>
                        </Group>
                    </Stack>
                )}
                {application.status === "APPROVED" && (
                    <Button
                        fullWidth
                        variant="light"
                        color="var(--primary)"
                        radius={radii.md}
                        leftSection={<IconRefresh size={14} />}
                        onClick={() => setResendModalOpen(true)}
                        loading={saving}
                    >
                        Resend link
                    </Button>
                )}
            </div>

            <ConfirmModal
                opened={resendModalOpen}
                onClose={() => setResendModalOpen(false)}
                onConfirm={handleApprove}
                onCancel={() => setResendModalOpen(false)}
                loading={saving}
                danger={false}
                title="Resend password-set link?"
                message="This generates a brand new link and invalidates the previous one -- if the teacher already has that email open, that link will stop working the moment you resend."
                confirmLabel="Resend"
            />
            
            <ConfirmModal
                opened={evalModalOpen}
                onClose={() => setEvalModalOpen(false)}
                onConfirm={handleCreateEvaluation}
                onCancel={() => setEvalModalOpen(false)}
                loading={saving}
                danger={false}
                title="Create Evaluation Batch"
                message="Schedule a demo classroom for this applicant. This will send them an email with a secure, temporary link."
                confirmLabel="Schedule Evaluation"
            >
                <Stack mt="md">
                    <TextInput 
                        type="datetime-local" 
                        label="Scheduled For" 
                        value={evalDate} 
                        onChange={(e) => setEvalDate(e.target.value)} 
                    />
                    <TextInput 
                        type="number" 
                        label="Duration (minutes)" 
                        value={evalDuration} 
                        onChange={(e) => setEvalDuration(e.target.value)} 
                    />
                </Stack>
            </ConfirmModal>
        </Paper>
    );
}
