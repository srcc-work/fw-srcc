"use client";
import { useScreen } from "@/hooks/useScreen";

import { useRef, useState } from "react";
import useSWR from "swr";
import { Plus, Pencil1, Trash1, Gallery, Close, Eye, EyeDisabled } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, Textarea, NumberInput, Select } from "@/components/ui/FormFields";

export interface FieldConfig {
    key: string;
    label: string;
    kind: "text" | "textarea" | "number" | "select" | "image" | "boolean" | "json" | "date";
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
    /** Thumbnails: round for people, square for photos/covers. */
    imageShape?: "round" | "square";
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
    imageShape = "round",
}: SiteContentListEditorProps) {
    const thumbRadius = imageShape === "round" ? "rounded-full" : "rounded-md";
    const uploadKeyRef = useRef("imageUrl");
    const notifications = useNotifications();
    const { data, isLoading, mutate } = useSWR(token ? ["/admin/site-content/all", token] : null, swrFetcher);
    const items: any[] = data?.[type] || [];

    const [opener, setOpener] = useScreen<any>(type, null, (id) => items.find((x) => x.id === id));
    const formOpen = !!opener, editingId: string | null = opener?.id ?? null;
    const [form, setForm] = useState<Record<string, any>>({});
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
    const [deleting, setDeleting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const defaultFor = (f: FieldConfig) => {
        if (f.kind === "number") return 0;
        if (f.kind === "boolean") return true;
        if (f.kind === "json") return "{}";
        return "";
    };

    // The form starts from the item each time a screen opens, also when it was opened by its address.
    const [filled, setFilled] = useState<any>(null);
    if (opener !== filled) {
        setFilled(opener);
        const initial: Record<string, any> = {};
        if (opener) fields.forEach((f) => {
            const raw = opener === "new" ? undefined : opener[f.key];
            initial[f.key] = opener !== "new" && f.kind === "json" ? JSON.stringify(raw ?? {}, null, 2) : raw ?? defaultFor(f);
        });
        setForm(initial);
    }
    const openCreate = () => setOpener("new");

    const handleSave = async () => {
        for (const f of fields) {
            if (f.required && f.kind !== "boolean" && !String(form[f.key] ?? "").trim()) {
                notifications.show({ title: "Validation", message: `${f.label} is required.`, color: "yellow" });
                return;
            }
        }
        const payload: Record<string, any> = { ...form };
        for (const f of fields) {
            if (f.kind === "json") {
                try {
                    payload[f.key] = JSON.parse(form[f.key] || "{}");
                } catch {
                    notifications.show({ title: "Validation", message: `${f.label} must be valid JSON.`, color: "yellow" });
                    return;
                }
            }
        }
        setSaving(true);
        try {
            if (editingId) {
                await apiFetch(`/admin/site-content/${type}/${editingId}`, token, {
                    method: "PATCH",
                    body: JSON.stringify(payload),
                });
            } else {
                await apiFetch(`/admin/site-content/${type}`, token, {
                    method: "POST",
                    body: JSON.stringify(payload),
                });
            }
            setOpener(null);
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

    const handleImageSelect = async (file: File, key: string) => {
        setUploading(true);
        try {
            const urlData = await apiFetch("/admin/site-content/upload-image-url", token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.signedUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload image");
            setForm((f) => ({ ...f, [key]: urlData.publicUrl }));
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="rounded-xl border p-4" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
            <div className="flex items-center justify-between mb-4">
                <span
                    className="text-xs font-medium rounded-full px-2.5 py-1"
                    style={{ backgroundColor: "var(--surface)", color: "var(--text-muted)" }}
                >
                    {items.length} item{items.length === 1 ? "" : "s"}
                </span>
                <Button size="sm" onClick={openCreate} color={colors.primary}>
                    <Plus size={16} className="mr-1" />
                    {addLabel}
                </Button>
            </div>

            {isLoading && (
                <div className="flex justify-center py-8">
                    <span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                </div>
            )}

            {!isLoading && items.length === 0 && (
                <p className="text-sm text-center py-6" style={{ color: "var(--text-muted)" }}>{emptyLabel}</p>
            )}

            {!isLoading && items.length > 0 && (
                <div className="grid gap-2 md:grid-cols-2">
                    {items.map((item) => (
                        <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg px-3 py-2"
                            style={{ backgroundColor: "var(--surface)" }}
                        >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                {(item.imageUrl || item.coverUrl) && (
                                    <img
                                        src={item.imageUrl || item.coverUrl}
                                        alt=""
                                        className={`w-8 h-8 ${thumbRadius} object-cover shrink-0`}
                                        style={{ border: "2px solid var(--border)" }}
                                    />
                                )}
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                                        {renderTitle(item)}
                                    </p>
                                    {renderSubtitle && (
                                        <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>{renderSubtitle(item)}</p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setOpener(item)}
                                    aria-label={`Edit ${renderTitle(item)}`}
                                    className="flex items-center justify-center w-7 h-7 rounded-md text-white"
                                    style={{ backgroundColor: colors.primary }}
                                >
                                    <Pencil1 size={14} />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget({ id: item.id, label: renderTitle(item) })}
                                    aria-label={`Delete ${renderTitle(item)}`}
                                    className="flex items-center justify-center w-7 h-7 rounded-md text-white bg-red-600"
                                >
                                    <Trash1 size={14} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Modal opened={formOpen} onClose={() => setOpener(null)} title={editingId ? addLabel.replace(/^Add/, "Edit") : addLabel} size="md" placement="drawer">
                <div className="flex flex-col gap-3">
                    {fields.map((f) => {
                        if (f.kind === "textarea") {
                            return (
                                <Textarea
                                    key={f.key}
                                    label={f.label}
                                    placeholder={f.placeholder}
                                    minRows={2}
                                    value={form[f.key] ?? ""}
                                    onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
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
                                    data={f.options ?? []}
                                    value={form[f.key] ?? null}
                                    onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
                                />
                            );
                        }
                        if (f.kind === "boolean") {
                            return (
                                <label key={f.key} className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                                    <input
                                        type="checkbox"
                                        checked={!!form[f.key]}
                                        onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.checked }))}
                                        className="w-4 h-4 rounded"
                                    />
                                    {form[f.key] ? <Eye size={14} /> : <EyeDisabled size={14} />}
                                    {f.label}
                                </label>
                            );
                        }
                        if (f.kind === "json") {
                            return (
                                <Textarea
                                    key={f.key}
                                    label={f.label}
                                    placeholder={f.placeholder}
                                    minRows={6}
                                    value={form[f.key] ?? "{}"}
                                    onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
                                />
                            );
                        }
                        if (f.kind === "image") {
                            return (
                                <div key={f.key}>
                                    <p className="text-sm font-medium mb-1" style={{ color: "var(--text-primary)" }}>{f.label}</p>
                                    <div className="flex items-center gap-3">
                                        {form[f.key] ? (
                                            <div className="relative">
                                                <img
                                                    src={form[f.key]}
                                                    alt=""
                                                    className={`w-14 h-14 ${thumbRadius} object-cover`}
                                                    style={{ border: "2px solid var(--border)" }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setForm((prev) => ({ ...prev, [f.key]: "" }))}
                                                    className="absolute -top-1 -right-1 flex items-center justify-center w-4 h-4 rounded-full bg-red-600 text-white"
                                                >
                                                    <Close size={10} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div
                                                className={`w-14 h-14 ${thumbRadius}`}
                                                style={{ border: "2px solid var(--border)", backgroundColor: "var(--surface)" }}
                                            />
                                        )}
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            loading={uploading}
                                            onClick={() => {
                                                uploadKeyRef.current = f.key;
                                                fileInputRef.current?.click();
                                            }}
                                        >
                                            <Gallery size={14} className="mr-1" />
                                            {form[f.key] ? "Replace photo" : "Upload photo"}
                                        </Button>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) handleImageSelect(file, uploadKeyRef.current);
                                                e.target.value = "";
                                            }}
                                        />
                                    </div>
                                </div>
                            );
                        }
                        return (
                            <TextInput
                                key={f.key}
                                label={f.label}
                                placeholder={f.placeholder}
                                type={f.kind === "date" ? "date" : "text"}
                                value={f.kind === "date" ? String(form[f.key] ?? "").slice(0, 10) : form[f.key] ?? ""}
                                onChange={(v) => setForm((prev) => ({ ...prev, [f.key]: v }))}
                            />
                        );
                    })}
                    <div className="screen-actions">
                        <Button variant="outline" color="gray" onClick={() => setOpener(null)}>Cancel</Button>
                        <Button loading={saving} onClick={handleSave} color={colors.primary}>Save</Button>
                    </div>
                </div>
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
        </div>
    );
}
