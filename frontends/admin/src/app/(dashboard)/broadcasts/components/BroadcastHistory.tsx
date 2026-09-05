"use client";

import { useState } from "react";
import useSWR from "swr";
import { Text, Badge, Group, Modal, Stack, Divider } from "@mantine/core";
import { ManagementTable } from "@/components/ManagementTable";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";

interface BroadcastRecord {
    id: string;
    subject: string;
    messageTemplate: string;
    targetRole: string;
    recipientCount: number;
    channels: string[];
    actionUrl: string | null;
    createdAt: string;
    senderId: string;
    senderName: string;
}

const fetcher = ([url, token]: [string, string]) => apiFetch(url, token);

export function BroadcastHistory() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading } = useSWR(token ? ["/admin/broadcasts", token] : null, fetcher);
    const broadcasts: BroadcastRecord[] = data?.broadcasts || [];
    const [preview, setPreview] = useState<BroadcastRecord | null>(null);

    return (
        <Stack gap="md">
            <ManagementTable
                rows={broadcasts}
                getId={(b) => b.id}
                getSearchText={(b) => `${b.subject} ${b.senderName}`}
                searchPlaceholder="Search past broadcasts..."
                emptyMessage={isLoading ? "Loading..." : "No broadcasts sent yet."}
                onRowClick={(b) => setPreview(b)}
                columns={[
                    { key: "subject", label: "Subject", render: (b) => <Text size="sm" fw={500}>{b.subject}</Text> },
                    { key: "role", label: "Role", render: (b) => <Badge variant="light" color="ocean">{b.targetRole}</Badge> },
                    { key: "count", label: "Recipients", render: (b) => <Text size="sm">{b.recipientCount}</Text> },
                    {
                        key: "channels", label: "Channels", render: (b) => (
                            <Group gap={4}>
                                {b.channels.map((c) => <Badge key={c} size="xs" variant="dot">{c === "IN_APP" ? "In-app" : "Email"}</Badge>)}
                            </Group>
                        ),
                    },
                    {
                        key: "sender", label: "Sent by", render: (b) => (
                            <Group gap={4} wrap="nowrap">
                                <Text size="sm" c="dimmed" truncate>{b.senderName}</Text>
                                <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace", flexShrink: 0 }}>{shortId(b.senderId)}</Badge>
                            </Group>
                        ),
                    },
                    { key: "when", label: "Sent", render: (b) => <Text size="sm" c="dimmed">{new Date(b.createdAt).toLocaleString()}</Text> },
                ]}
            />

            <Modal opened={!!preview} onClose={() => setPreview(null)} title={preview?.subject} size="md">
                {preview && (
                    <Stack gap="sm">
                        <Group gap="xs">
                            <Badge variant="light" color="ocean">{preview.targetRole}</Badge>
                            <Badge variant="light">{preview.recipientCount} recipients</Badge>
                            {preview.channels.map((c) => <Badge key={c} size="sm" variant="dot">{c === "IN_APP" ? "In-app" : "Email"}</Badge>)}
                        </Group>
                        <Divider />
                        <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>{preview.messageTemplate}</Text>
                        {preview.actionUrl && (
                            <Text size="xs" c="dimmed">Action link: {preview.actionUrl}</Text>
                        )}
                        <Text size="xs" c="dimmed">Sent by {preview.senderName} [{shortId(preview.senderId)}] on {new Date(preview.createdAt).toLocaleString()}</Text>
                    </Stack>
                )}
            </Modal>
        </Stack>
    );
}
