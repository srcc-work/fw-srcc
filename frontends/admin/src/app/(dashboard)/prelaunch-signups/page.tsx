"use client";
import { useState } from "react";
import useSWR from "swr";
import { PageShell } from "@/components/PageShell";
import { IconMailFast, IconSend } from "@tabler/icons-react";
import { Table, Group, Stack, Text, Loader, Paper, Badge, Button, ActionIcon, Tooltip, Modal, TextInput, Textarea, Alert } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Signup {
    id: string;
    email: string;
    parentName: string;
    studentName: string;
    studentClass: string;
    phone: string;
    city: string;
    board: string;
    createdAt: string;
    notifiedAt: string | null;
}

function formatLastNotified(notifiedAt: string | null): string {
    if (!notifiedAt) return "Never";
    return new Date(notifiedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

const DEFAULT_SUBJECT = "Flextudy is live!";
const DEFAULT_MESSAGE = "Hi {name},\n\nFlextudy is officially live! Thanks for joining our early waitlist — head over to flextudy.in to book your first free demo class.\n\nSee you there,\nThe Flextudy Team";

type ComposeTarget = { mode: "all"; count: number } | { mode: "single"; id: string; email: string };

export default function PrelaunchSignupsPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";

    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/prelaunch-signups", token] : null,
        swrFetcher,
    );
    const signups: Signup[] = data?.signups || [];
    const notNotified: number = data?.notNotified ?? 0;
    const total: number = data?.total ?? signups.length;

    const [sending, setSending] = useState(false);
    const [compose, setCompose] = useState<ComposeTarget | null>(null);
    const [subject, setSubject] = useState(DEFAULT_SUBJECT);
    const [message, setMessage] = useState(DEFAULT_MESSAGE);

    const openComposeAll = () => {
        setSubject(DEFAULT_SUBJECT);
        setMessage(DEFAULT_MESSAGE);
        setCompose({ mode: "all", count: total });
    };

    const openComposeOne = (id: string, email: string) => {
        setSubject(DEFAULT_SUBJECT);
        setMessage(DEFAULT_MESSAGE);
        setCompose({ mode: "single", id, email });
    };

    const closeCompose = () => {
        if (sending) return;
        setCompose(null);
    };

    const handleSend = async () => {
        if (!compose) return;
        setSending(true);
        try {
            if (compose.mode === "all") {
                const res = await apiFetch("/admin/prelaunch-signups/notify", token, {
                    method: "POST",
                    body: JSON.stringify({ subject, message }),
                });
                notifications.show({
                    title: "Sent",
                    message: `Notified ${res.notified} signup(s). Email delivery is currently a logged test stub - check backend logs for the [MockEmail] entries.`,
                    color: "teal",
                });
            } else {
                await apiFetch(`/admin/prelaunch-signups/${compose.id}/notify`, token, {
                    method: "POST",
                    body: JSON.stringify({ subject, message }),
                });
                notifications.show({
                    title: "Sent",
                    message: `Notified ${compose.email}. Email delivery is currently a logged test stub - check backend logs for the [MockEmail] entry.`,
                    color: "teal",
                });
            }
            mutate();
            setCompose(null);
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSending(false);
        }
    };

    return (
        <PageShell title="Prelaunch Signups" icon={<IconMailFast size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                <Stack gap="md">
                    <Group justify="space-between" align="flex-start">
                        <div>
                            <Text size="sm" c="dimmed">
                                Everyone who joined the waitlist on the pre-launch site. {notNotified} not yet notified.
                            </Text>
                        </div>
                        <Button
                            leftSection={<IconSend size={16} />}
                            color="ocean"
                            disabled={total === 0}
                            onClick={openComposeAll}
                        >
                            Notify All ({total})
                        </Button>
                    </Group>

                    <Paper withBorder radius={radii.lg} p={0} style={{ overflow: "hidden" }}>
                        {isLoading ? (
                            <div className="flex justify-center py-12"><Loader color="blue" /></div>
                        ) : signups.length === 0 ? (
                            <Text size="sm" c="dimmed" ta="center" py="xl">
                                No signups yet.
                            </Text>
                        ) : (
                            <Table.ScrollContainer minWidth={1100}>
                                <Table verticalSpacing="sm" horizontalSpacing="md">
                                    <Table.Thead>
                                        <Table.Tr>
                                            <Table.Th>Parent</Table.Th>
                                            <Table.Th>Student</Table.Th>
                                            <Table.Th>Class</Table.Th>
                                            <Table.Th>Board</Table.Th>
                                            <Table.Th>Email</Table.Th>
                                            <Table.Th>Phone</Table.Th>
                                            <Table.Th>City</Table.Th>
                                            <Table.Th>Joined</Table.Th>
                                            <Table.Th>Last Notified</Table.Th>
                                            <Table.Th>Status</Table.Th>
                                            <Table.Th />
                                        </Table.Tr>
                                    </Table.Thead>
                                    <Table.Tbody>
                                        {signups.map((s) => (
                                            <Table.Tr key={s.id}>
                                                <Table.Td>{s.parentName}</Table.Td>
                                                <Table.Td>
                                                    <Group gap={4} wrap="nowrap">
                                                        <Text size="sm" truncate>{s.studentName}</Text>
                                                        <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace", flexShrink: 0 }}>
                                                            {shortId(s.id)}
                                                        </Badge>
                                                    </Group>
                                                </Table.Td>
                                                <Table.Td>{s.studentClass}</Table.Td>
                                                <Table.Td>{s.board}</Table.Td>
                                                <Table.Td>{s.email}</Table.Td>
                                                <Table.Td>{s.phone}</Table.Td>
                                                <Table.Td>{s.city}</Table.Td>
                                                <Table.Td>{new Date(s.createdAt).toLocaleDateString()}</Table.Td>
                                                <Table.Td>
                                                    <Text size="sm" c={s.notifiedAt ? undefined : "dimmed"}>
                                                        {formatLastNotified(s.notifiedAt)}
                                                    </Text>
                                                </Table.Td>
                                                <Table.Td>
                                                    {s.notifiedAt ? (
                                                        <Badge color="teal" variant="light">Notified</Badge>
                                                    ) : (
                                                        <Badge color="gray" variant="light">Pending</Badge>
                                                    )}
                                                </Table.Td>
                                                <Table.Td>
                                                    <Tooltip label={s.notifiedAt ? "Send another message" : "Send a message"} withArrow>
                                                        <ActionIcon
                                                            variant="light"
                                                            color="ocean"
                                                            onClick={() => openComposeOne(s.id, s.email)}
                                                            aria-label={`Message ${s.email}`}
                                                        >
                                                            <IconSend size={16} />
                                                        </ActionIcon>
                                                    </Tooltip>
                                                </Table.Td>
                                            </Table.Tr>
                                        ))}
                                    </Table.Tbody>
                                </Table>
                            </Table.ScrollContainer>
                        )}
                    </Paper>
                </Stack>
            </div>

            <Modal
                opened={compose !== null}
                onClose={closeCompose}
                title={compose?.mode === "all" ? `Message all ${compose.count} signup(s)` : `Message ${compose?.mode === "single" ? compose.email : ""}`}
                centered
                size="lg"
                radius="lg"
            >
                <Stack gap="md">
                    {compose?.mode === "all" && (
                        <Alert color="ocean" variant="light">
                            This sends the same message below to every signup on the list, regardless of whether
                            they've been notified before. Can be sent as many times as you want.
                        </Alert>
                    )}
                    <TextInput
                        label="Subject"
                        value={subject}
                        onChange={(e) => setSubject(e.currentTarget.value)}
                    />
                    <Textarea
                        label="Message"
                        description="Use {name} anywhere you want the parent's name filled in."
                        value={message}
                        onChange={(e) => setMessage(e.currentTarget.value)}
                        minRows={8}
                        autosize
                    />
                    <Group justify="flex-end" gap="sm">
                        <Button variant="light" color="gray" onClick={closeCompose} disabled={sending}>
                            Cancel
                        </Button>
                        <Button
                            color="ocean"
                            leftSection={<IconSend size={16} />}
                            loading={sending}
                            disabled={!subject.trim() || !message.trim()}
                            onClick={handleSend}
                        >
                            {compose?.mode === "all" ? `Send to ${compose.count}` : "Send"}
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </PageShell>
    );
}
