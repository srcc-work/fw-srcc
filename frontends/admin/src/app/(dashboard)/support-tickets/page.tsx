"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import {
    Modal,
    TextInput,
    Select,
    Button,
    Badge,
    Text,
    Group,
    Stack,
    ThemeIcon,
    Loader,
    ScrollArea,
    SegmentedControl,
} from "@mantine/core";
import { IconLifebuoy, IconMoodEmpty, IconSearch } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { PageShell } from "@/components/PageShell";
import { StatCard } from "@/components/ui/StatCard";
import { apiFetch } from "@/lib/portal";
import { useAdmin } from "@/modules/admin/AdminContext";
import { shortId } from "@/lib/shortId";
import { STATUS_META, PRIORITY_META, PRIORITY_OPTIONS } from "@/lib/supportTaxonomy";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const STATUS_OPTIONS = [
    { value: "open", label: "Open" },
    { value: "in_progress", label: "In Progress" },
    { value: "resolved", label: "Resolved" },
    { value: "closed", label: "Closed" },
];

interface Ticket {
    id: string;
    userId: string;
    userRole: string;
    category: string;
    subcategory: string | null;
    subject: string;
    description: string;
    status: string;
    priority: string;
    requesterName: string;
    requesterEmail: string;
    createdAt: string;
}

function TicketDetailModal({ ticketId, token, onClose, onChanged }: { ticketId: string | null; token: string; onClose: () => void; onChanged: () => void }) {
    const { data, mutate } = useSWR(ticketId && token ? [`/support/tickets/${ticketId}`, token] : null, swrFetcher);
    const [reply, setReply] = useState("");
    const [sending, setSending] = useState(false);
    const [updating, setUpdating] = useState(false);
    const ticket = data?.ticket;
    const messages = data?.messages || [];

    const updateTicket = async (patch: Record<string, any>) => {
        if (!ticketId) return;
        setUpdating(true);
        try {
            await apiFetch(`/admin/support-tickets/${ticketId}`, token, { method: "PATCH", body: JSON.stringify(patch) });
            mutate();
            onChanged();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setUpdating(false);
        }
    };

    const handleReply = async () => {
        if (!reply.trim() || !ticketId) return;
        setSending(true);
        try {
            await apiFetch(`/support/tickets/${ticketId}/messages`, token, { method: "POST", body: JSON.stringify({ message: reply.trim() }) });
            setReply("");
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSending(false);
        }
    };

    return (
        <Modal opened={!!ticketId} onClose={onClose} title={ticket?.subject || "Ticket"} size="lg" radius="lg" centered>
            {!ticket ? (
                <Group justify="center" py="xl"><Loader size="sm" /></Group>
            ) : (
                <Stack gap="md">
                    <Group gap={8} wrap="wrap">
                        <Badge color="gray" variant="dot">{ticket.category}{ticket.subcategory ? ` · ${ticket.subcategory}` : ""}</Badge>
                        <Badge variant="outline" color="gray">{ticket.userRole}</Badge>
                        <Badge variant="outline" color="gray" style={{ fontFamily: "monospace" }}>ID {shortId(ticket.userId)}</Badge>
                    </Group>
                    <Text size="sm" fw={600}>{ticket.requesterName} · {ticket.requesterEmail}</Text>
                    {ticket.classInfo && <Text size="xs" c="dimmed">Class: {ticket.classInfo.title}</Text>}
                    {ticket.batchInfo && <Text size="xs" c="dimmed">Batch: {ticket.batchInfo.name}</Text>}
                    <Text size="xs" c="dimmed">
                        Raised {new Date(ticket.createdAt).toLocaleString([], { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </Text>
                    <Text size="sm">{ticket.description}</Text>

                    <Group grow>
                        <Select
                            label="Status"
                            data={STATUS_OPTIONS}
                            value={ticket.status}
                            onChange={(v) => v && updateTicket({ status: v })}
                            disabled={updating}
                            allowDeselect={false}
                        />
                        <Select
                            label="Priority"
                            data={PRIORITY_OPTIONS}
                            value={ticket.priority}
                            onChange={(v) => v && updateTicket({ priority: v })}
                            disabled={updating}
                            allowDeselect={false}
                        />
                    </Group>

                    <ScrollArea.Autosize mah={260}>
                        <Stack gap="sm">
                            {messages.map((m: any) => (
                                <div
                                    key={m.id}
                                    className={`rounded-xl p-3 max-w-[85%] ${m.senderRole === "ADMIN" ? "self-end bg-sky-50 dark:bg-sky-900/20 ml-auto" : "self-start bg-slate-100 dark:bg-slate-800"}`}
                                >
                                    <Text size="xs" fw={700} c={m.senderRole === "ADMIN" ? "ocean" : "dimmed"}>
                                        {m.senderRole === "ADMIN" ? "You (Support)" : m.senderName}
                                    </Text>
                                    <Text size="sm" mt={2}>{m.message}</Text>
                                </div>
                            ))}
                            {messages.length === 0 && (
                                <Text size="xs" c="dimmed" ta="center" py="md">No replies yet.</Text>
                            )}
                        </Stack>
                    </ScrollArea.Autosize>

                    <Group gap={6} wrap="nowrap">
                        <TextInput
                            placeholder="Reply to requester..."
                            value={reply}
                            onChange={(e) => setReply(e.currentTarget.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleReply()}
                            style={{ flex: 1 }}
                        />
                        <Button loading={sending} onClick={handleReply} disabled={!reply.trim()}>Send</Button>
                    </Group>
                </Stack>
            )}
        </Modal>
    );
}

export default function AdminSupportTicketsPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [search, setSearch] = useState("");
    const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

    const highlightParams = useSearchParams();
    useEffect(() => {
        const id = highlightParams.get("highlight");
        if (id) setActiveTicketId(id);
    }, [highlightParams]);

    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/support-tickets${statusFilter !== "all" ? `?status=${statusFilter}` : ""}`, token] : null,
        swrFetcher,
    );
    const tickets: Ticket[] = data?.tickets || [];

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return tickets;
        return tickets.filter((t) =>
            t.subject.toLowerCase().includes(q) ||
            t.requesterName.toLowerCase().includes(q) ||
            t.requesterEmail.toLowerCase().includes(q) ||
            shortId(t.userId).toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q),
        );
    }, [tickets, search]);

    const stats = useMemo(() => {
        const open = tickets.filter((t) => t.status === "open").length;
        const inProgress = tickets.filter((t) => t.status === "in_progress").length;
        const urgent = tickets.filter((t) => t.priority === "urgent" && t.status !== "resolved" && t.status !== "closed").length;
        return { open, inProgress, urgent, total: tickets.length };
    }, [tickets]);

    return (
        <PageShell title="Support Tickets" icon={<IconLifebuoy size={20} />}>
            <div className="p-6 max-w-5xl mx-auto w-full">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                    <StatCard label="Open" value={stats.open} icon={<IconLifebuoy size={20} />} />
                    <StatCard label="In Progress" value={stats.inProgress} icon={<IconLifebuoy size={20} />} delay={0.1} />
                    <StatCard label="Urgent (unresolved)" value={stats.urgent} icon={<IconLifebuoy size={20} />} delay={0.2} />
                    <StatCard label="Total" value={stats.total} icon={<IconLifebuoy size={20} />} delay={0.3} />
                </div>

                <Group justify="space-between" mb="md" wrap="wrap">
                    <SegmentedControl
                        value={statusFilter}
                        onChange={setStatusFilter}
                        data={[{ label: "All", value: "all" }, ...STATUS_OPTIONS]}
                    />
                    <TextInput
                        placeholder="Search by subject, requester, email, or ID..."
                        leftSection={<IconSearch size={14} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        w={280}
                    />
                </Group>

                {isLoading ? (
                    <Group justify="center" py="xl"><Loader color="blue" /></Group>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <ThemeIcon size={56} radius="xl" variant="light" color="gray" className="mb-4">
                            <IconMoodEmpty size={26} />
                        </ThemeIcon>
                        <Text fw={600} className="text-[var(--text-primary)]">No tickets found</Text>
                    </div>
                ) : (
                    <Stack gap="sm">
                        {filtered.map((t) => (
                            <button
                                key={t.id}
                                onClick={() => setActiveTicketId(t.id)}
                                className="w-full text-left rounded-2xl border p-4 transition-colors hover:border-sky-400 dark:hover:border-sky-700"
                                style={{ backgroundColor: "var(--surface-card)", borderColor: "var(--border)" }}
                            >
                                <Group justify="space-between" wrap="nowrap">
                                    <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
                                        <Text fw={700} size="sm" className="text-[var(--text-primary)]" truncate>{t.subject}</Text>
                                        <Badge variant="outline" size="xs" color="gray" style={{ fontFamily: "monospace", flexShrink: 0 }}>
                                            {shortId(t.userId)}
                                        </Badge>
                                    </Group>
                                    <Badge color={STATUS_META[t.status]?.color} variant="light" size="sm">{STATUS_META[t.status]?.label}</Badge>
                                </Group>
                                <Group gap={6} mt={6}>
                                    <Badge color="gray" variant="dot" size="xs">{t.category}</Badge>
                                    <Badge color={PRIORITY_META[t.priority]?.color} variant="outline" size="xs">{PRIORITY_META[t.priority]?.label}</Badge>
                                    <Text size="xs" c="dimmed">{t.requesterName} ({t.userRole.toLowerCase()})</Text>
                                </Group>
                                <Text size="xs" c="dimmed" mt={6} lineClamp={2}>{t.description}</Text>
                            </button>
                        ))}
                    </Stack>
                )}
            </div>

            <TicketDetailModal
                ticketId={activeTicketId}
                token={token}
                onClose={() => setActiveTicketId(null)}
                onChanged={mutate}
            />
        </PageShell>
    );
}
