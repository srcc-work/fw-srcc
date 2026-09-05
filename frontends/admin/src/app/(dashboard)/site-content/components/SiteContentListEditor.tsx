"use client";

import { useRef, useState } from "react";
import useSWR from "swr";
import {
    Stack,
    Group,
    Text,
    Button,
    ActionIcon,
    Paper,
    Badge,
    Modal,
    TextInput,
    Textarea,
    NumberInput,
    Select,
    Loader,
    Avatar,
} from "@mantine/core";
import { IconPlus, IconPencil, IconTrash, IconPhotoPlus, IconX } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

export interface FieldConfig {
    key: string;
    label: string;
    kind: "text" | "textarea" | "number" | "select" | "image";
    options?: { value: string; label: string }[];
    required?: boolean;
    placeholder?: string;
}

interface SiteContentListEditorProps {
    type: string;
    fields: FieldConfig[];
    token: string;
    emptyLabel: string;
    renderTitle: (item: any) => string;
    renderSubtitle?: (item: any) => string;
    addLabel: string;
}

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function SiteContentListEditor({
    type,
    fields,
    token,
    emptyLabel,
    renderTitle,
    renderSubtitle,
    addLabel,
}: SiteContentListEditorProps) {
    const { data, isLoading, mutate } = useSWR(token ? ["/site-content", token] : null, swrFetcher);
    const items: any[] = data?.[type] || [];

    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<Record<string, any>>({});
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
    const [deleting, setDeleting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const openCreate = () => {
        const initial: Record<string, any> = {};
        fields.forEach((f) => { initial[f.key] = f.kind === "number" ? 0 : ""; });
        setForm(initial);
        setEditingId(null);
        setFormOpen(true);
    };

    const openEdit = (item: any) => {
        const initial: Record<string, any> = {};
        fields.forEach((f) => { initial[f.key] = item[f.key] ?? (f.kind === "number" ? 0 : ""); });
        setForm(initial);
        setEditingId(item.id);
        setFormOpen(true);
    };

    const handleSave = async () => {
        for (const f of fields) {
            if (f.required && !String(form[f.key] ?? "").trim()) {
                notifications.show({ title: "Validation", message: `${f.label} is required.`, color: "yellow" });
                return;
            }
        }
        setSaving(true);
        try {
            if (editingId) {
                await apiFetch(`/admin/site-content/${type}/${editingId}`, token, {
                    method: "PATCH",
                    body: JSON.stringify(form),
                });
            } else {
                await apiFetch(`/admin/site-content/${type}`, token, {
                    method: "POST",
                    body: JSON.stringify(form),
                });
            }
            setFormOpen(false);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await apiFetch(`/admin/site-content/${type}/${deleteTarget.id}`, token, { method: "DELETE" });
            setDeleteTarget(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
        }
    };

    const handleImageSelect = async (file: File) => {
        setUploading(true);
        try {
            const urlData = await apiFetch("/admin/site-content/upload-image-url", token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.signedUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload image");
            setForm((f) => ({ ...f, imageUrl: urlData.publicUrl }));
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setUploading(false);
        }
    };

    return (
        <Paper withBorder p="md" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
            <Group justify="space-between" mb="md">
                <Badge variant="light" color="gray" size="sm">{items.length} item{items.length === 1 ? "" : "s"}</Badge>
                <Button leftSection={<IconPlus size={16} />} size="xs" onClick={openCreate} color="var(--primary)">
                    {addLabel}
                </Button>
            </Group>

            {isLoading && <div className="flex justify-center py-8"><Loader size="sm" color="blue" /></div>}

            {!isLoading && items.length === 0 && (
                <Text size="sm" c="dimmed" ta="center" py="lg">{emptyLabel}</Text>
            )}

            {!isLoading && items.length > 0 && (
                <Stack gap={6}>
                    {items.map((item) => (
                        <Group key={item.id} justify="space-between" wrap="nowrap" p="xs" className="rounded-lg" style={{ backgroundColor: "var(--surface)" }}>
                            <Group gap="sm" wrap="nowrap" style={{ flex: 1, minWidth: 0 }}>
                                {item.imageUrl && (
                                    <Avatar src={item.imageUrl} size={32} radius="xl" style={{ border: "2px solid var(--border)" }} />
                                )}
                                <div style={{ minWidth: 0 }}>
                                    <Text size="sm" fw={600} className="text-[var(--text-primary)]" truncate>
                                        {renderTitle(item)}
                                    </Text>
                                    {renderSubtitle && (
                                        <Text size="xs" c="dimmed" truncate>{renderSubtitle(item)}</Text>
                                    )}
                                </div>
                            </Group>
                            <Group gap={4} wrap="nowrap">
                                <ActionIcon size="sm" color="ocean" variant="light" onClick={() => openEdit(item)}>
                                    <IconPencil size={14} />
                                </ActionIcon>
                                <ActionIcon size="sm" color="red" variant="light" onClick={() => setDeleteTarget({ id: item.id, label: renderTitle(item) })}>
                                    <IconTrash size={14} />
                                </ActionIcon>
                            </Group>
                        </Group>
                    ))}
                </Stack>
            )}

            <Modal opened={formOpen} onClose={() => setFormOpen(false)} title={editingId ? "Edit item" : addLabel} centered radius="lg">
                <Stack gap="sm">
                    {fields.map((f) => {
                        if (f.kind === "textarea") {
                            return (
                                <Textarea
                                    key={f.key}
                                    label={f.label}
                                    placeholder={f.placeholder}
                                    autosize
                                    minRows={2}
                                    value={form[f.key] ?? ""}
                                    onChange={(e) => {
                                        const v = e.currentTarget.value;
                                        setForm((prev) => ({ ...prev, [f.key]: v }));
                                    }}
                                />
                            );
                        }
                        if (f.kind === "number") {
                            return (
                                <NumberInput
                                    key={f.key}
                                    label={f.label}
                                    value={form[f.key] ?? 0}
                                    onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
                                />
                            );
                        }
                        if (f.kind === "select") {
                            return (
                                <Select
                                    key={f.key}
                                    label={f.label}
                                    data={f.options}
                                    value={form[f.key] ?? null}
                                    onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
                                />
                            );
                        }
                        if (f.kind === "image") {
                            return (
                                <div key={f.key}>
                                    <Text size="sm" fw={500} mb={4}>{f.label}</Text>
                                    <Group gap="sm">
                                        {form[f.key] ? (
                                            <div className="relative">
                                                <Avatar src={form[f.key]} size={56} radius="xl" style={{ border: "2px solid var(--border)" }} />
                                                <ActionIcon
                                                    size="xs"
                                                    color="red"
                                                    variant="filled"
                                                    radius="xl"
                                                    style={{ position: "absolute", top: -4, right: -4 }}
                                                    onClick={() => setForm((prev) => ({ ...prev, [f.key]: "" }))}
                                                >
                                                    <IconX size={10} />
                                                </ActionIcon>
                                            </div>
                                        ) : (
                                            <Avatar size={56} radius="xl" style={{ border: "2px solid var(--border)", backgroundColor: "var(--surface)" }} />
                                        )}
                                        <Button
                                            size="xs"
                                            variant="light"
                                            loading={uploading}
                                            leftSection={<IconPhotoPlus size={14} />}
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            {form[f.key] ? "Replace photo" : "Upload photo"}
                                        </Button>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/*"
                                            style={{ display: "none" }}
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) handleImageSelect(file);
                                                e.target.value = "";
                                            }}
                                        />
                                    </Group>
                                </div>
                            );
                        }
                        return (
                            <TextInput
                                key={f.key}
                                label={f.label}
                                placeholder={f.placeholder}
                                value={form[f.key] ?? ""}
                                onChange={(e) => {
                                    const v = e.currentTarget.value;
                                    setForm((prev) => ({ ...prev, [f.key]: v }));
                                }}
                            />
                        );
                    })}
                    <Group justify="flex-end" mt="sm">
                        <Button variant="light" color="gray" onClick={() => setFormOpen(false)}>Cancel</Button>
                        <Button loading={saving} onClick={handleSave} color="var(--primary)">Save</Button>
                    </Group>
                </Stack>
            </Modal>

            <ConfirmModal
                opened={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                title="Delete item?"
                message={`"${deleteTarget?.label}" will be removed from the live site immediately.`}
                confirmLabel="Delete"
                danger
                loading={deleting}
                onConfirm={handleDelete}
            />
        </Paper>
    );
}
