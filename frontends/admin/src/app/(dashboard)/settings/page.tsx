"use client";
import { useState } from "react";
import useSWR from "swr";
import { PageShell } from "@/components/PageShell";
import { IconAdjustmentsAlt, IconPlus, IconTrash, IconPencilCheck, IconX } from "@tabler/icons-react";
import {
    SegmentedControl,
    TextInput,
    Button,
    Group,
    Stack,
    Text,
    Loader,
    ActionIcon,
    Paper,
    Badge,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

// Every dropdown across the platform's public forms (landing's Book-a-Demo and
// Teach-With-Us modals, plus this same list reused for batch/bundle subject &
// grade pickers) reads from these option tables instead of a hardcoded array —
// this page is the one place admin manages all of them.
const OPTION_TYPES: { value: string; label: string; hint: string }[] = [
    { value: "subject", label: "Subjects", hint: "Powers the subject picker everywhere - batches, bundles, both landing forms." },
    { value: "grade", label: "Grades", hint: "Single-grade picker used by the student demo-booking form." },
    { value: "board", label: "Boards", hint: "Education board picker, shared by both landing forms." },
    { value: "language", label: "Languages", hint: "Course language, used by both landing forms." },
    { value: "degree", label: "Teacher Degrees", hint: "Highest-qualification options on the Teach With Us form." },
    { value: "gradeRange", label: "Teacher Grade Ranges", hint: "Primary grade band a teacher applicant selects, e.g. \"Grades 6-8\"." },
    { value: "medium", label: "Teaching Mediums", hint: "Instruction medium options on the Teach With Us form." },
    { value: "timeSlot", label: "Demo Time Slots", hint: "Time-band options for booking a demo class." },
];

interface OptionRow {
    id: string;
    name: string;
}

export default function AdminSettingsPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [type, setType] = useState<string>("subject");
    const [newName, setNewName] = useState("");
    const [adding, setAdding] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingName, setEditingName] = useState("");
    const [pendingAction, setPendingAction] = useState<
        { kind: "rename"; id: string; from: string; to: string } | { kind: "delete"; id: string; name: string } | null
    >(null);
    const [confirming, setConfirming] = useState(false);

    const { data, isLoading, mutate } = useSWR(
        token ? [`/options/${type}`, token] : null,
        swrFetcher,
    );
    const options: OptionRow[] = data?.options || [];
    const activeType = OPTION_TYPES.find((t) => t.value === type)!;

    const handleAdd = async () => {
        const name = newName.trim();
        if (!name) return;
        setAdding(true);
        try {
            await apiFetch(`/admin/options/${type}`, token, {
                method: "POST",
                body: JSON.stringify({ name }),
            });
            setNewName("");
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setAdding(false);
        }
    };

    // Renaming or deleting an option can ripple across every dropdown/bundle
    // that references it platform-wide (e.g. deleting a subject in use by
    // existing bundles/batches) — both go through a confirmation step instead
    // of firing immediately on click.
    const requestRename = (id: string) => {
        const to = editingName.trim();
        if (!to) return;
        const from = options.find((o) => o.id === id)?.name || "";
        setPendingAction({ kind: "rename", id, from, to });
    };

    const requestDelete = (id: string) => {
        const name = options.find((o) => o.id === id)?.name || "";
        setPendingAction({ kind: "delete", id, name });
    };

    const handleConfirmAction = async () => {
        if (!pendingAction) return;
        setConfirming(true);
        try {
            if (pendingAction.kind === "rename") {
                await apiFetch(`/admin/options/${type}/${pendingAction.id}`, token, {
                    method: "PATCH",
                    body: JSON.stringify({ name: pendingAction.to }),
                });
                setEditingId(null);
            } else {
                await apiFetch(`/admin/options/${type}/${pendingAction.id}`, token, { method: "DELETE" });
            }
            mutate();
            setPendingAction(null);
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setConfirming(false);
        }
    };

    return (
        <PageShell title="Platform Settings" icon={<IconAdjustmentsAlt size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[900px] mx-auto">
                <Text size="sm" c="dimmed" mb="lg">
                    Manage the option lists that populate dropdowns and chip-pickers across the platform -
                    add, rename, or remove entries without touching code. Every list below is read live by
                    the relevant form; new entries show up immediately.
                </Text>

                <SegmentedControl
                    fullWidth
                    value={type}
                    onChange={(v) => { setType(v); setEditingId(null); }}
                    data={OPTION_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                    mb="md"
                    color="var(--primary)"
                />

                <Paper withBorder p="md" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                    <Group justify="space-between" align="flex-start" mb="md">
                        <div>
                            <Text fw={700} className="text-[var(--text-primary)]">{activeType.label}</Text>
                            <Text size="xs" c="dimmed">{activeType.hint}</Text>
                        </div>
                        <Badge variant="light" color="gray" size="sm">{options.length} option{options.length === 1 ? "" : "s"}</Badge>
                    </Group>

                    <Group mb="md" gap="xs">
                        <TextInput
                            placeholder={`Add a new ${activeType.label.toLowerCase().replace(/s$/, "")}...`}
                            value={newName}
                            onChange={(e) => setNewName(e.currentTarget.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
                            style={{ flex: 1 }}
                        />
                        <Button leftSection={<IconPlus size={16} />} loading={adding} onClick={handleAdd} color="var(--primary)">
                            Add
                        </Button>
                    </Group>

                    {isLoading && (
                        <div className="flex justify-center py-8"><Loader size="sm" color="blue" /></div>
                    )}

                    {!isLoading && options.length === 0 && (
                        <Text size="sm" c="dimmed" ta="center" py="lg">
                            No {activeType.label.toLowerCase()} yet - add the first one above.
                        </Text>
                    )}

                    {!isLoading && options.length > 0 && (
                        <Stack gap={6}>
                            {options.map((o) => (
                                <Group
                                    key={o.id}
                                    justify="space-between"
                                    wrap="nowrap"
                                    p="xs"
                                    className="rounded-lg"
                                    style={{ backgroundColor: "var(--surface)" }}
                                >
                                    {editingId === o.id ? (
                                        <>
                                            <TextInput
                                                size="xs"
                                                value={editingName}
                                                onChange={(e) => setEditingName(e.currentTarget.value)}
                                                onKeyDown={(e) => e.key === "Enter" && requestRename(o.id)}
                                                style={{ flex: 1 }}
                                                autoFocus
                                            />
                                            <Group gap={4} wrap="nowrap">
                                                <ActionIcon size="sm" color="teal" variant="light" onClick={() => requestRename(o.id)}>
                                                    <IconPencilCheck size={14} />
                                                </ActionIcon>
                                                <ActionIcon size="sm" color="gray" variant="light" onClick={() => setEditingId(null)}>
                                                    <IconX size={14} />
                                                </ActionIcon>
                                            </Group>
                                        </>
                                    ) : (
                                        <>
                                            <Text
                                                size="sm"
                                                className="text-[var(--text-primary)] cursor-pointer"
                                                style={{ flex: 1 }}
                                                onClick={() => { setEditingId(o.id); setEditingName(o.name); }}
                                            >
                                                {o.name}
                                            </Text>
                                            <ActionIcon size="sm" color="red" variant="light" onClick={() => requestDelete(o.id)}>
                                                <IconTrash size={14} />
                                            </ActionIcon>
                                        </>
                                    )}
                                </Group>
                            ))}
                        </Stack>
                    )}
                </Paper>
            </div>

            <ConfirmModal
                opened={!!pendingAction}
                onClose={() => setPendingAction(null)}
                title={pendingAction?.kind === "delete" ? "Delete option?" : "Rename option?"}
                message={
                    pendingAction?.kind === "delete"
                        ? `"${pendingAction.name}" will be removed from every ${activeType.label.toLowerCase()} dropdown platform-wide. Anything already using it (bundles, batches, requests) keeps its existing value, but it won't be selectable for new ones.`
                        : pendingAction?.kind === "rename"
                          ? `Rename "${pendingAction.from}" to "${pendingAction.to}"? This changes the label everywhere it's already used, not just for new selections.`
                          : ""
                }
                confirmLabel={pendingAction?.kind === "delete" ? "Delete" : "Rename"}
                danger={pendingAction?.kind === "delete"}
                loading={confirming}
                onConfirm={handleConfirmAction}
            />
        </PageShell>
    );
}
