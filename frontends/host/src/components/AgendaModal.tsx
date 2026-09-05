"use client";

import { Modal, Textarea, Button, Group, Text, ActionIcon, Loader, FileButton, Paper, Stack } from "@mantine/core";
import { IconTrash, IconFile, IconUpload } from "@tabler/icons-react";
import { useState, useEffect } from "react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";

export function AgendaModal({
    opened,
    onClose,
    value,
    onChange,
    onSave,
    saving,
    classId,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    value: string;
    onChange: (value: string) => void;
    onSave: () => void;
    saving: boolean;
    classId?: string;
    token?: string;
}) {
    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (opened && classId && token) {
            fetchNotes();
        } else {
            setNotes([]);
        }
    }, [opened, classId, token]);

    const fetchNotes = async () => {
        setLoadingNotes(true);
        try {
            const data = await apiFetch(`/classes/${classId}/notes`, token!);
            if (data.success) {
                setNotes(data.notes);
            }
        } catch (err: any) {
            console.error(err);
        } finally {
            setLoadingNotes(false);
        }
    };

    const handleUpload = async (file: File | null) => {
        if (!file || !classId || !token) return;
        setUploading(true);
        try {
            // 1. Get upload URL
            const urlData = await apiFetch(`/teacher/classes/${classId}/notes/upload-url`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name })
            });

            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");

            // 2. Upload file
            const uploadRes = await fetch(urlData.signedUrl, {
                method: "PUT",
                body: file,
            });

            if (!uploadRes.ok) throw new Error("Failed to upload file");

            // 3. Create note record. Store the private object path, not the
            // signed-upload response's publicUrl — that's a raw Supabase
            // Storage URL, and the bucket is private (see storageUrl.ts). The
            // path is resolved to a short-lived signed URL server-side on
            // every read (see getClassNotes/viewClassNote).
            const noteData = await apiFetch(`/teacher/classes/${classId}/notes`, token, {
                method: "POST",
                body: JSON.stringify({
                    fileName: file.name,
                    fileUrl: urlData.path,
                    fileType: file.type || "application/octet-stream"
                })
            });

            if (!noteData.success) throw new Error(noteData.error || "Failed to create note");

            notifications.show({ title: "Success", message: "Note attached and students notified.", color: "green" });
            fetchNotes();
        } catch (err: any) {
            notifications.show({ title: "Upload Failed", message: err.message, color: "red" });
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (noteId: string) => {
        if (!confirm("Are you sure you want to delete this note?")) return;
        try {
            await apiFetch(`/teacher/classes/${classId}/notes/${noteId}`, token!, { method: "DELETE" });
            fetchNotes();
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Failed to delete note", color: "red" });
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<span className="font-bold">Session Agenda & Notes</span>}
            centered
            radius="md"
            size="lg"
        >
            <Stack>
                <Textarea
                    placeholder="Enter class agenda or focus topics..."
                    value={value}
                    onChange={(e) => onChange(e.currentTarget.value)}
                    minRows={3}
                    data-autofocus
                    label="Agenda Text"
                />

                <div>
                    <Group justify="space-between" mb="xs">
                        <Text size="sm" fw={500}>Attached Documents & Notes</Text>
                        <FileButton onChange={handleUpload} accept="application/pdf,.doc,.docx,.ppt,.pptx,image/*">
                            {(props) => (
                                <Button {...props} size="xs" variant="light" leftSection={<IconUpload size={14} />} loading={uploading}>
                                    Upload Document
                                </Button>
                            )}
                        </FileButton>
                    </Group>

                    {loadingNotes ? (
                        <div className="flex justify-center py-4"><Loader size="sm" /></div>
                    ) : notes.length === 0 ? (
                        <Text c="dimmed" size="sm" fs="italic">No documents attached.</Text>
                    ) : (
                        <Stack gap="xs">
                            {notes.map(note => (
                                <Paper key={note.id} p="xs" withBorder>
                                    <Group justify="space-between" wrap="nowrap">
                                        <Group gap="sm" wrap="nowrap" style={{ overflow: "hidden" }}>
                                            <IconFile size={20} className="text-gray-500 shrink-0" />
                                            <Text size="sm" truncate>{note.fileName}</Text>
                                        </Group>
                                        <Group gap="xs" wrap="nowrap">
                                            <Button
                                                component="a"
                                                href={note.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                size="xs"
                                                variant="light"
                                            >
                                                View
                                            </Button>
                                            <ActionIcon color="red" variant="subtle" onClick={() => handleDelete(note.id)}>
                                                <IconTrash size={16} />
                                            </ActionIcon>
                                        </Group>
                                    </Group>
                                </Paper>
                            ))}
                        </Stack>
                    )}
                </div>

                <Button fullWidth mt="md" color="ocean" onClick={onSave} loading={saving}>
                    Save Agenda
                </Button>
            </Stack>
        </Modal>
    );
}
