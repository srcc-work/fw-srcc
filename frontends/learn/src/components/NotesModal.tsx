"use client";

import { Modal, Paper, Stack, Group, Text, Loader, Button } from "@mantine/core";
import { IconFile } from "@tabler/icons-react";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/portal";

export function NotesModal({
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
    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (opened && classId && token) {
            fetchNotes();
        } else {
            setNotes([]);
            setError("");
        }
    }, [opened, classId, token]);

    const fetchNotes = async () => {
        setLoadingNotes(true);
        setError("");
        try {
            const data = await apiFetch(`/classes/${classId}/notes`, token!);
            if (data.success) {
                setNotes(data.notes);
            } else {
                setError(data.error || "Failed to load notes");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoadingNotes(false);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<span className="font-bold">Class Notes & Documents</span>}
            centered
            radius="md"
        >
            <div className="min-h-[150px]">
                {loadingNotes ? (
                    <div className="flex justify-center items-center h-full py-8">
                        <Loader size="sm" />
                    </div>
                ) : error ? (
                    <Text c="red" size="sm" ta="center" py="xl">{error}</Text>
                ) : notes.length === 0 ? (
                    <Text c="dimmed" size="sm" fs="italic" ta="center" py="xl">
                        No documents have been attached to this class by the teacher.
                    </Text>
                ) : (
                    <Stack gap="xs">
                        {notes.map(note => (
                            <Paper key={note.id} p="xs" withBorder>
                                <Group justify="space-between" wrap="nowrap">
                                    <Group gap="sm" wrap="nowrap" style={{ overflow: "hidden" }}>
                                        <IconFile size={20} className="text-ocean-500 shrink-0" />
                                        <Text size="sm" truncate>{note.fileName}</Text>
                                    </Group>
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
                                </Group>
                            </Paper>
                        ))}
                    </Stack>
                )}
            </div>
        </Modal>
    );
}
