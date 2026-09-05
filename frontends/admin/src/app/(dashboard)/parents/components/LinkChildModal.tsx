"use client";

import { useMemo, useState } from "react";
import { Modal, TextInput, Select, Button, Group, Stack, Text, ScrollArea, UnstyledButton, Avatar } from "@mantine/core";
import { IconSearch, IconCircleCheck } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";

const RELATIONSHIP_OPTIONS = ["Mother", "Father", "Guardian"];

export function LinkChildModal({
    opened,
    onClose,
    parentId,
    parentName,
    students,
    alreadyLinkedIds,
    token,
    onLinked,
}: {
    opened: boolean;
    onClose: () => void;
    parentId: string;
    parentName: string;
    students: { id: string; fullName: string; email: string; grade?: string | null; avatarUrl?: string | null }[];
    alreadyLinkedIds: string[];
    token: string;
    onLinked: () => void;
}) {
    const [query, setQuery] = useState("");
    const [studentId, setStudentId] = useState<string | null>(null);
    const [relationship, setRelationship] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const candidates = students.filter((s) => !alreadyLinkedIds.includes(s.id));
    const results = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return [];
        return candidates
            .filter((s) => s.fullName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || shortId(s.id).toLowerCase().includes(q))
            .slice(0, 6);
    }, [query, candidates]);

    const selectedStudent = candidates.find((s) => s.id === studentId);

    const handleLink = async () => {
        if (!studentId) return;
        setLoading(true);
        try {
            const res = await apiFetch("/admin/parent-links", token, {
                method: "POST",
                body: JSON.stringify({ parentId, studentId, relationship }),
            });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Linked", message: "Student linked to parent.", color: "teal" });
            setStudentId(null);
            setQuery("");
            setRelationship(null);
            onClose();
            onLinked();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<Text fw={700}>Link Child to Parent</Text>}
            centered
            radius="md"
        >
            <Stack gap="md">
                <div>
                    <Text size="xs" fw={700} tt="uppercase" c="dimmed">Parent Name</Text>
                    <Text size="sm" fw={600}>{parentName}</Text>
                </div>

                <div>
                    <Text size="sm" fw={500} mb={4}>Search Student</Text>
                    <TextInput
                        placeholder="Search by name or email..."
                        leftSection={<IconSearch size={14} />}
                        value={selectedStudent ? selectedStudent.fullName : query}
                        onChange={(e) => {
                            setQuery(e.currentTarget.value);
                            setStudentId(null);
                        }}
                    />
                    {!selectedStudent && results.length > 0 && (
                        <ScrollArea.Autosize mah={200} mt={6}>
                            <Stack gap={2}>
                                {results.map((s) => (
                                    <UnstyledButton
                                        key={s.id}
                                        onClick={() => {
                                            setStudentId(s.id);
                                            setQuery(s.fullName);
                                        }}
                                        p={8}
                                        style={{ borderRadius: 8, border: "1px solid var(--border)" }}
                                    >
                                        <Group justify="space-between" wrap="nowrap">
                                            <Group gap={8} wrap="nowrap">
                                                <Avatar src={s.avatarUrl} radius="xl" size="sm" color="ocean">
                                                    {s.fullName[0]?.toUpperCase()}
                                                </Avatar>
                                                <div>
                                                    <Group gap={6} wrap="nowrap">
                                                        <Text size="sm" fw={500}>{s.fullName}</Text>
                                                        <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>[{shortId(s.id)}]</Text>
                                                    </Group>
                                                    <Text size="xs" c="dimmed">{s.grade ? `Grade ${s.grade} · ` : ""}{s.email}</Text>
                                                </div>
                                            </Group>
                                        </Group>
                                    </UnstyledButton>
                                ))}
                            </Stack>
                        </ScrollArea.Autosize>
                    )}
                    {selectedStudent && (
                        <Group gap={6} mt={6}>
                            <IconCircleCheck size={14} color="var(--success)" />
                            <Text size="xs" c="var(--success)">{selectedStudent.fullName} selected</Text>
                        </Group>
                    )}
                </div>

                <Select
                    label="Relationship"
                    placeholder="Select relationship"
                    data={RELATIONSHIP_OPTIONS}
                    value={relationship}
                    onChange={setRelationship}
                    clearable
                />

                <Group justify="flex-end">
                    <Button variant="default" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button color="ocean" disabled={!studentId} loading={loading} onClick={handleLink}>
                        Confirm Link
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}
