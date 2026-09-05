"use client";

import { useState } from "react";
import {
    TextInput, Textarea, Button, Group, Stack, Text, Chip, Collapse,
    Checkbox, Card, Badge, Divider,
} from "@mantine/core";
import { IconSend, IconLink, IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import type { TargetRole, BroadcastFilters, Recipient } from "./RecipientPicker";

// Kept in sync with broadcastControllers.ts's buildVars() server-side —
// these are the only tokens that actually resolve at send time.
const VARS_BY_ROLE: Record<TargetRole, string[]> = {
    STUDENT: ["name", "email", "grade", "city"],
    TEACHER: ["name", "email", "subjects"],
    PARENT: ["name", "email"],
    ADMIN: ["name", "email"],
};

function renderTemplate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_m, key) => vars[key] ?? "");
}

export function ComposeForm({
    role,
    filters,
    recipients,
    selectedIds,
    onSent,
}: {
    role: TargetRole;
    filters: BroadcastFilters;
    recipients: Recipient[];
    selectedIds: Set<string>;
    onSent: () => void;
}) {
    const { session } = useAdmin();
    const token = session?.access_token || "";

    const [subject, setSubject] = useState("");
    const [message, setMessage] = useState("");
    const [actionOpen, setActionOpen] = useState(false);
    const [actionUrl, setActionUrl] = useState("");
    const [actionHighlightId, setActionHighlightId] = useState("");
    const [channels, setChannels] = useState<string[]>(["IN_APP"]);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [sending, setSending] = useState(false);

    const selected = recipients.filter((r) => selectedIds.has(r.id));
    const sampleRecipient = selected[0];
    const previewVars = sampleRecipient ? { name: sampleRecipient.name, email: sampleRecipient.email, ...sampleRecipient.extra } : {};

    const insertVar = (v: string) => setMessage((m) => `${m}{{${v}}}`);

    const canSend = subject.trim().length > 0 && message.trim().length > 0 && selected.length > 0 && channels.length > 0;

    const handleSend = async () => {
        setSending(true);
        try {
            const res = await apiFetch("/admin/broadcasts/send", token, {
                method: "POST",
                body: JSON.stringify({
                    subject,
                    messageTemplate: message,
                    targetRole: role,
                    filters,
                    recipientUserIds: [...selectedIds],
                    channels,
                    actionUrl: actionUrl.trim() || undefined,
                    actionHighlightId: actionHighlightId.trim() || undefined,
                }),
            });
            notifications.show({
                title: "Broadcast sent",
                message: `Delivered to ${res.recipientCount} recipient(s).`,
                color: "teal",
            });
            setSubject("");
            setMessage("");
            setActionUrl("");
            setActionHighlightId("");
            setConfirmOpen(false);
            onSent();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSending(false);
        }
    };

    return (
        <Stack gap="md">
            <Divider label="Compose" labelPosition="left" />

            <TextInput
                label="Subject"
                placeholder="e.g. New feature: dark mode is here!"
                value={subject}
                onChange={(e) => setSubject(e.currentTarget.value)}
                required
            />

            <Stack gap={6}>
                <Textarea
                    label="Message"
                    placeholder="Hi {{name}}, ..."
                    autosize
                    minRows={4}
                    value={message}
                    onChange={(e) => setMessage(e.currentTarget.value)}
                    required
                />
                <Group gap={6}>
                    <Text size="xs" c="dimmed">Insert variable:</Text>
                    {VARS_BY_ROLE[role].map((v) => (
                        <Chip key={v} size="xs" variant="outline" onClick={() => insertVar(v)} checked={false}>
                            {`{{${v}}}`}
                        </Chip>
                    ))}
                </Group>
            </Stack>

            <Button
                variant="light"
                size="xs"
                w="fit-content"
                leftSection={<IconLink size={14} />}
                rightSection={actionOpen ? <IconChevronUp size={14} /> : <IconChevronDown size={14} />}
                onClick={() => setActionOpen((o) => !o)}
            >
                Add action link (optional)
            </Button>
            <Collapse expanded={actionOpen}>
                <Group grow>
                    <TextInput
                        label="Target URL"
                        placeholder="/batches or /exercises"
                        value={actionUrl}
                        onChange={(e) => setActionUrl(e.currentTarget.value)}
                    />
                    <TextInput
                        label="Element ID (advanced, optional)"
                        placeholder="e.g. a batch or exam id"
                        description={'Deep-links via ?highlight=<id> against a matching id="{prefix}-<id>" on the target page — not validated.'}
                        value={actionHighlightId}
                        onChange={(e) => setActionHighlightId(e.currentTarget.value)}
                    />
                </Group>
            </Collapse>

            <Checkbox.Group
                label="Delivery channels"
                value={channels}
                onChange={setChannels}
            >
                <Group gap="lg" mt={4}>
                    <Checkbox value="IN_APP" label="In-app notification" />
                    <Checkbox value="EMAIL" label="Email" />
                </Group>
            </Checkbox.Group>

            {sampleRecipient && (subject || message) && (
                <Card withBorder radius="md" p="md">
                    <Text size="xs" c="dimmed" mb={4}>Preview (rendered for {sampleRecipient.name})</Text>
                    <Text fw={700} size="sm">{renderTemplate(subject, previewVars)}</Text>
                    <Text size="sm" mt={4} style={{ whiteSpace: "pre-wrap" }}>{renderTemplate(message, previewVars)}</Text>
                </Card>
            )}

            <Group justify="flex-end">
                <Badge variant="light" color="ocean" size="lg">{selected.length} selected</Badge>
                <Button
                    leftSection={<IconSend size={16} />}
                    color="ocean"
                    disabled={!canSend}
                    onClick={() => setConfirmOpen(true)}
                >
                    Send to {selected.length} {selected.length === 1 ? "person" : "people"}
                </Button>
            </Group>

            <ConfirmModal
                opened={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                title="Send this broadcast?"
                message={`This sends "${subject}" to ${selected.length} ${role.toLowerCase()}(s) via ${channels.join(" + ").toLowerCase().replace("in_app", "in-app")}. This can't be undone.`}
                confirmLabel="Send"
                danger={false}
                loading={sending}
                onConfirm={handleSend}
            />
        </Stack>
    );
}
