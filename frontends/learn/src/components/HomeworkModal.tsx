"use client";

import { Modal, Paper, Stack, Group, Text, Loader, Button, Badge, FileButton } from "@mantine/core";
import { IconFile, IconUpload, IconCheck, IconClock } from "@tabler/icons-react";
import { useState, useEffect } from "react";
import { notifications } from "@mantine/notifications";
import { apiFetch, getApiBaseUrl } from "@/lib/portal";

const ACCEPT = "application/pdf,.doc,.docx,.ppt,.pptx,image/*";

interface Homework {
    id: string;
    title: string;
    description: string | null;
    fileName: string | null;
    fileUrl: string | null;
    dueAt: string;
    isPastDue: boolean;
    ownSubmission: { id: string; fileName: string; fileUrl: string; submittedAt: string } | null;
}

export function HomeworkModal({
    opened,
    onClose,
    classId,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    classId?: string;
    token?: string;
}) {
    const [homework, setHomework] = useState<Homework[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [submittingId, setSubmittingId] = useState<string | null>(null);

    useEffect(() => {
        if (opened && classId && token) {
            fetchHomework();
        } else {
            setHomework([]);
            setError("");
        }
    }, [opened, classId, token]);

    const fetchHomework = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiFetch(`/classes/${classId}/homework`, token!);
            if (data.success) {
                setHomework(data.homework);
            } else {
                setError(data.error || "Failed to load homework");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (hw: Homework, file: File | null) => {
        if (!file || !token) return;
        setSubmittingId(hw.id);
        try {
            const urlData = await apiFetch(`/student/homework/${hw.id}/upload-url`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");

            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload file");

            const submitData = await apiFetch(`/student/homework/${hw.id}/submit`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name, filePath: urlData.path, fileType: file.type }),
            });
            if (!submitData.success) throw new Error(submitData.error || "Failed to submit homework");

            notifications.show({ title: "Submitted", message: "Your homework has been submitted.", color: "green" });
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Submission failed", message: err.message, color: "red" });
        } finally {
            setSubmittingId(null);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<span className="font-bold">Homework</span>}
            centered
            radius="md"
            size="lg"
        >
            <div className="min-h-[150px]">
                {loading ? (
                    <div className="flex justify-center items-center h-full py-8">
                        <Loader size="sm" />
                    </div>
                ) : error ? (
                    <Text c="red" size="sm" ta="center" py="xl">{error}</Text>
                ) : homework.length === 0 ? (
                    <Text c="dimmed" size="sm" fs="italic" ta="center" py="xl">
                        No homework has been assigned for this class.
                    </Text>
                ) : (
                    <Stack gap="md">
                        {homework.map((hw) => {
                            const due = new Date(hw.dueAt);
                            return (
                                <Paper key={hw.id} p="sm" withBorder radius="md">
                                    <Group justify="space-between" align="flex-start" wrap="nowrap" mb={4}>
                                        <div style={{ minWidth: 0 }}>
                                            <Text size="sm" fw={700} truncate>{hw.title}</Text>
                                            {hw.description && (
                                                <Text size="xs" c="dimmed" mt={2}>{hw.description}</Text>
                                            )}
                                        </div>
                                        {hw.ownSubmission ? (
                                            <Badge color="teal" leftSection={<IconCheck size={12} />}>Submitted</Badge>
                                        ) : hw.isPastDue ? (
                                            <Badge color="red" leftSection={<IconClock size={12} />}>Deadline passed</Badge>
                                        ) : (
                                            <Badge color="yellow" variant="light" leftSection={<IconClock size={12} />}>Pending</Badge>
                                        )}
                                    </Group>
                                    <Text size="xs" c="dimmed" mb="xs">
                                        Due {due.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} at{" "}
                                        {due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                    </Text>

                                    {hw.fileUrl && (
                                        <Button
                                            component="a"
                                            href={hw.fileUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            size="xs"
                                            variant="light"
                                            leftSection={<IconFile size={13} />}
                                            mb="xs"
                                        >
                                            {hw.fileName || "Assignment file"}
                                        </Button>
                                    )}

                                    {hw.ownSubmission ? (
                                        <Group gap="xs">
                                            <Text size="xs" c="dimmed">Your submission:</Text>
                                            <Button
                                                component="a"
                                                href={hw.ownSubmission.fileUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                size="xs"
                                                variant="subtle"
                                                leftSection={<IconFile size={13} />}
                                            >
                                                {hw.ownSubmission.fileName}
                                            </Button>
                                        </Group>
                                    ) : hw.isPastDue ? (
                                        <Text size="xs" c="red" fs="italic">
                                            Submission window closed — you can no longer upload for this homework.
                                        </Text>
                                    ) : (
                                        <FileButton onChange={(f) => handleSubmit(hw, f)} accept={ACCEPT}>
                                            {(props) => (
                                                <Button
                                                    {...props}
                                                    size="xs"
                                                    color="ocean"
                                                    leftSection={<IconUpload size={13} />}
                                                    loading={submittingId === hw.id}
                                                >
                                                    Submit homework
                                                </Button>
                                            )}
                                        </FileButton>
                                    )}
                                </Paper>
                            );
                        })}
                    </Stack>
                )}
            </div>
        </Modal>
    );
}
