"use client";

import { Modal, TextInput, Textarea, Button, Group, Text, ActionIcon, Loader, FileButton, Paper, Stack, Badge } from "@mantine/core";
import { DateTimePicker } from "@mantine/dates";
import { IconTrash, IconFile, IconUpload, IconCheck, IconClock } from "@tabler/icons-react";
import { useState, useEffect } from "react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";

const ACCEPT = "application/pdf,.doc,.docx,.ppt,.pptx,image/*";

interface Homework {
    id: string;
    title: string;
    description: string | null;
    fileName: string | null;
    fileUrl: string | null;
    dueAt: string;
    isPastDue: boolean;
    submissionCount?: number;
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

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [dueAt, setDueAt] = useState<Date | null>(null);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        if (opened && classId && token) {
            fetchHomework();
        } else {
            setHomework([]);
            setTitle("");
            setDescription("");
            setDueAt(null);
            setPendingFile(null);
        }
    }, [opened, classId, token]);

    const fetchHomework = async () => {
        setLoading(true);
        try {
            const data = await apiFetch(`/classes/${classId}/homework`, token!);
            if (data.success) setHomework(data.homework);
        } catch (err: any) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!title.trim() || !dueAt || !classId || !token) {
            notifications.show({ title: "Missing info", message: "Title and due date are required.", color: "yellow" });
            return;
        }
        setCreating(true);
        try {
            let fileName: string | undefined;
            let filePath: string | undefined;
            let fileType: string | undefined;

            if (pendingFile) {
                const urlData = await apiFetch(`/teacher/classes/${classId}/homework/upload-url`, token, {
                    method: "POST",
                    body: JSON.stringify({ fileName: pendingFile.name }),
                });
                if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
                const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: pendingFile });
                if (!uploadRes.ok) throw new Error("Failed to upload file");
                fileName = pendingFile.name;
                filePath = urlData.path;
                fileType = pendingFile.type;
            }

            const data = await apiFetch(`/teacher/classes/${classId}/homework`, token, {
                method: "POST",
                body: JSON.stringify({
                    title: title.trim(),
                    description: description.trim() || undefined,
                    fileName,
                    filePath,
                    fileType,
                    dueAt: dueAt.toISOString(),
                }),
            });
            if (!data.success) throw new Error(data.error || "Failed to assign homework");

            notifications.show({ title: "Assigned", message: "Homework assigned and students notified.", color: "green" });
            setTitle("");
            setDescription("");
            setDueAt(null);
            setPendingFile(null);
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (homeworkId: string) => {
        if (!confirm("Delete this homework assignment? Student submissions will be removed too.")) return;
        try {
            await apiFetch(`/teacher/homework/${homeworkId}`, token!, { method: "DELETE" });
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Failed to delete homework", color: "red" });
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
            <Stack>
                {loading ? (
                    <div className="flex justify-center py-4"><Loader size="sm" /></div>
                ) : homework.length > 0 ? (
                    <Stack gap="xs">
                        {homework.map((hw) => (
                            <Paper key={hw.id} p="sm" withBorder radius="md">
                                <Group justify="space-between" align="flex-start" wrap="nowrap">
                                    <div style={{ minWidth: 0 }}>
                                        <Text size="sm" fw={700} truncate>{hw.title}</Text>
                                        <Text size="xs" c="dimmed">
                                            Due {new Date(hw.dueAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                        </Text>
                                        <Group gap={6} mt={4}>
                                            <Badge size="xs" variant="light" color="ocean" leftSection={<IconCheck size={10} />}>
                                                {hw.submissionCount ?? 0} submitted
                                            </Badge>
                                            {hw.isPastDue && (
                                                <Badge size="xs" variant="light" color="red" leftSection={<IconClock size={10} />}>
                                                    Deadline passed
                                                </Badge>
                                            )}
                                        </Group>
                                    </div>
                                    <ActionIcon color="red" variant="subtle" onClick={() => handleDelete(hw.id)}>
                                        <IconTrash size={16} />
                                    </ActionIcon>
                                </Group>
                            </Paper>
                        ))}
                    </Stack>
                ) : (
                    <Text c="dimmed" size="sm" fs="italic">No homework assigned for this class yet.</Text>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Text size="sm" fw={600} mb="xs">Assign new homework</Text>
                    <Stack gap="sm">
                        <TextInput
                            label="Title"
                            placeholder="e.g. Chapter 4 practice problems"
                            value={title}
                            onChange={(e) => setTitle(e.currentTarget.value)}
                        />
                        <Textarea
                            label="Instructions (optional)"
                            placeholder="What should students do?"
                            value={description}
                            onChange={(e) => setDescription(e.currentTarget.value)}
                            minRows={2}
                        />
                        <DateTimePicker
                            label="Due date & time"
                            placeholder="Pick due date and time"
                            value={dueAt}
                            onChange={(v) => setDueAt(v ? new Date(v) : null)}
                            minDate={new Date()}
                            clearable
                        />
                        <Group justify="space-between">
                            <FileButton onChange={setPendingFile} accept={ACCEPT}>
                                {(props) => (
                                    <Button {...props} size="xs" variant="light" leftSection={<IconUpload size={14} />}>
                                        {pendingFile ? pendingFile.name : "Attach a file (optional)"}
                                    </Button>
                                )}
                            </FileButton>
                            {pendingFile && (
                                <ActionIcon variant="subtle" color="gray" onClick={() => setPendingFile(null)}>
                                    <IconTrash size={14} />
                                </ActionIcon>
                            )}
                        </Group>
                        <Button fullWidth color="ocean" onClick={handleCreate} loading={creating}>
                            Assign Homework
                        </Button>
                    </Stack>
                </div>
            </Stack>
        </Modal>
    );
}
