"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import {
    Modal,
    TextInput,
    Textarea,
    Select,
    Button,
    Badge,
    Text,
    Group,
    Stack,
    ThemeIcon,
    Loader,
    ScrollArea,
    Affix,
    ActionIcon,
} from "@mantine/core";
import { IconLifebuoy, IconPlus, IconSend, IconMoodEmpty } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import {
    SUPPORT_TAXONOMY,
    SUPPORT_CATEGORY_OPTIONS,
    PRIORITY_OPTIONS,
    STATUS_META,
    PRIORITY_META,
} from "@/lib/supportTaxonomy";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Ticket {
    id: string;
    category: string;
    subcategory: string | null;
    subject: string;
    description: string;
    status: string;
    priority: string;
    classId: string | null;
    batchId: string | null;
    createdAt: string;
    updatedAt: string;
}

function NewTicketModal({
    opened,
    onClose,
    token,
    classes,
    batches,
    onCreated,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    classes: { id: string; title: string }[];
    batches: { id: string; name: string }[];
    onCreated: () => void;
}) {
    const [category, setCategory] = useState<string | null>(null);
    const [subcategory, setSubcategory] = useState<string | null>(null);
    const [classId, setClassId] = useState<string | null>(null);
    const [batchId, setBatchId] = useState<string | null>(null);
    const [subject, setSubject] = useState("");
    const [description, setDescription] = useState("");
    const [priority, setPriority] = useState<string>("medium");
    const [submitting, setSubmitting] = useState(false);

    const categoryDef = category ? SUPPORT_TAXONOMY[category] : null;

    const reset = () => {
        setCategory(null);
        setSubcategory(null);
        setClassId(null);
        setBatchId(null);
        setSubject("");
        setDescription("");
        setPriority("medium");
    };

    const handleSubmit = async () => {
        if (!category || !subject.trim() || !description.trim()) {
            notifications.show({ title: "Missing info", message: "Pick a category and fill in subject + description.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            await apiFetch("/support/tickets", token, {
                method: "POST",
                body: JSON.stringify({
                    category,
                    subcategory,
                    subject: subject.trim(),
                    description: description.trim(),
                    classId,
                    batchId,
                    priority,
                }),
            });
            notifications.show({ title: "Ticket raised", message: "Our team will get back to you shortly.", color: "teal" });
            reset();
            onCreated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Raise a Support Ticket" size="lg" radius="lg" centered>
            <Stack gap="md">
                <Select
                    label="Category"
                    placeholder="What is this about?"
                    data={SUPPORT_CATEGORY_OPTIONS}
                    value={category}
                    onChange={(v) => { setCategory(v); setSubcategory(null); }}
                    required
                />
                {categoryDef && (
                    <Select
                        label="Subcategory"
                        placeholder="Be more specific"
                        data={categoryDef.subcategories}
                        value={subcategory}
                        onChange={setSubcategory}
                    />
                )}
                {categoryDef?.needsClass && (
                    <Select
                        label="Related class (optional)"
                        placeholder="Which class is this about?"
                        data={classes.map((c) => ({ value: c.id, label: c.title }))}
                        value={classId}
                        onChange={setClassId}
                        searchable
                        clearable
                    />
                )}
                {categoryDef?.needsBatch && (
                    <Select
                        label="Related batch (optional)"
                        placeholder="Which batch is this about?"
                        data={batches.map((b) => ({ value: b.id, label: b.name }))}
                        value={batchId}
                        onChange={setBatchId}
                        searchable
                        clearable
                    />
                )}
                <TextInput
                    label="Subject"
                    placeholder="Short summary of the issue"
                    value={subject}
                    onChange={(e) => setSubject(e.currentTarget.value)}
                    required
                />
                <Textarea
                    label="Description"
                    placeholder="Explain what happened, when, and anything that would help us investigate"
                    minRows={4}
                    autosize
                    value={description}
                    onChange={(e) => setDescription(e.currentTarget.value)}
                    required
                />
                <Select
                    label="Priority"
                    data={PRIORITY_OPTIONS}
                    value={priority}
                    onChange={(v) => setPriority(v || "medium")}
                    allowDeselect={false}
                />
                <Group justify="flex-end" mt="sm">
                    <Button variant="subtle" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button color="ocean" loading={submitting} onClick={handleSubmit} leftSection={<IconSend size={15} />}>
                        Submit Ticket
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}

function TicketDetailModal({ ticketId, token, onClose }: { ticketId: string | null; token: string; onClose: () => void }) {
    const { error,  data, mutate } = useSWR(ticketId && token ? [`/support/tickets/${ticketId}`, token] : null, swrFetcher);
    const [reply, setReply] = useState("");
    const [sending, setSending] = useState(false);
    const ticket = data?.ticket;
    const messages = data?.messages || [];

    const handleReply = async () => {
        if (!reply.trim() || !ticketId) return;
        setSending(true);
        try {
            await apiFetch(`/support/tickets/${ticketId}/messages`, token, {
                method: "POST",
                body: JSON.stringify({ message: reply.trim() }),
            });
            setReply("");
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSending(false);
        }
    };

                                if (error) {
                                    return (
                                        <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                                            <ApiErrorState onRetry={() => mutate()} />
                                        </div>
                                    );
                                }

    return (
        <Modal opened={!!ticketId} onClose={onClose} title={ticket?.subject || "Ticket"} size="lg" radius="lg" centered>
            {!ticket ? (
                <Group justify="center" py="xl"><Loader size="sm" /></Group>
            ) : (
                <Stack gap="md">
                    <Group gap={8}>
                        <Badge color={STATUS_META[ticket.status]?.color} variant="light">{STATUS_META[ticket.status]?.label}</Badge>
                        <Badge color={PRIORITY_META[ticket.priority]?.color} variant="outline">{PRIORITY_META[ticket.priority]?.label} priority</Badge>
                        <Badge color="gray" variant="dot">{ticket.category}{ticket.subcategory ? ` · ${ticket.subcategory}` : ""}</Badge>
                    </Group>
                    <Text size="xs" c="dimmed">
                        Raised {new Date(ticket.createdAt).toLocaleString([], { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </Text>
                    <Text size="sm">{ticket.description}</Text>

                    <ScrollArea.Autosize mah={260}>
                        <Stack gap="sm">
                            {messages.map((m: any) => (
                                <div
                                    key={m.id}
                                    className={`rounded-xl p-3 max-w-[85%] ${m.senderRole === "ADMIN" ? "self-start bg-slate-100 dark:bg-slate-800" : "self-end bg-sky-50 dark:bg-sky-900/20 ml-auto"}`}
                                >
                                    <Text size="xs" fw={700} c={m.senderRole === "ADMIN" ? "ocean" : "dimmed"}>
                                        {m.senderRole === "ADMIN" ? "Support Team" : m.senderName}
                                    </Text>
                                    <Text size="sm" mt={2}>{m.message}</Text>
                                </div>
                            ))}
                            {messages.length === 0 && (
                                <Text size="xs" c="dimmed" ta="center" py="md">No replies yet.</Text>
                            )}
                        </Stack>
                    </ScrollArea.Autosize>

                    {ticket.status !== "closed" && (
                        <Group gap={6} wrap="nowrap">
                            <TextInput
                                placeholder="Write a reply..."
                                value={reply}
                                onChange={(e) => setReply(e.currentTarget.value)}
                                onKeyDown={(e) => e.key === "Enter" && handleReply()}
                                style={{ flex: 1 }}
                            />
                            <Button loading={sending} onClick={handleReply} disabled={!reply.trim()}>Send</Button>
                        </Group>
                    )}
                </Stack>
            )}
        </Modal>
    );
}

export default function SupportPage() {
    const { session, classes } = useStudent();
    const token = session?.access_token || "";
    const [modalOpened, setModalOpened] = useState(false);
    const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
    const highlightParams = useSearchParams();
    useEffect(() => {
        const id = highlightParams.get("highlight");
        if (id) setActiveTicketId(id);
    }, [highlightParams]);

    const { data, isLoading, mutate, error } = useSWR(token ? ["/support/tickets", token] : null, swrFetcher);
    const { data: batchesData } = useSWR(token ? ["/student/batches", token] : null, swrFetcher);
    const tickets: Ticket[] = data?.tickets || [];
    const batches = (batchesData?.batches || []).map((b: any) => ({ id: b.id, name: b.name }));

    return (
        <PageShell
            title="Support"
            icon={<IconLifebuoy size={20} />}
            actions={
                <Button leftSection={<IconPlus size={16} />} color="ocean" onClick={() => setModalOpened(true)}>
                    Raise a Ticket
                </Button>
            }
        >
            <div className="p-6 max-w-3xl mx-auto w-full">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <Group justify="center" py="xl"><Loader color="blue" /></Group>
                ) : tickets.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <ThemeIcon size={56} radius="xl" variant="light" color="gray" className="mb-4">
                            <IconMoodEmpty size={26} />
                        </ThemeIcon>
                        <Text fw={600} className="text-slate-700 dark:text-slate-300">No tickets yet</Text>
                        <Text size="sm" c="dimmed" mt={4}>Hit a snag? Raise a ticket and our team will help out.</Text>
                    </div>
                ) : (
                    <Stack gap="sm">
                        {tickets.map((t) => (
                            <button
                                key={t.id}
                                onClick={() => setActiveTicketId(t.id)}
                                className="w-full text-left rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 transition-colors"
                            >
                                <Group justify="space-between" wrap="wrap">
                                    <Text fw={700} size="sm" className="text-slate-900 dark:text-white">{t.subject}</Text>
                                    <Badge color={STATUS_META[t.status]?.color} variant="light" size="sm">{STATUS_META[t.status]?.label}</Badge>
                                </Group>
                                <Group gap={6} mt={6}>
                                    <Badge color="gray" variant="dot" size="xs">{t.category}</Badge>
                                    <Badge color={PRIORITY_META[t.priority]?.color} variant="outline" size="xs">{PRIORITY_META[t.priority]?.label}</Badge>
                                    <Text size="xs" c="dimmed">
                                        {new Date(t.createdAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                                    </Text>
                                </Group>
                                <Text size="xs" c="dimmed" mt={6} lineClamp={2}>{t.description}</Text>
                            </button>
                        ))}
                    </Stack>
                )}
            </div>


            <NewTicketModal
                opened={modalOpened}
                onClose={() => setModalOpened(false)}
                token={token}
                classes={(classes || []).map((c: any) => ({ id: c.id, title: c.title }))}
                batches={batches}
                onCreated={mutate}
            />
            <TicketDetailModal ticketId={activeTicketId} token={token} onClose={() => { setActiveTicketId(null); mutate(); }} />
        </PageShell>
    );
}
