"use client";
import { useScreen } from "@/hooks/useScreen";
import { Paged } from "@/components/ui/Pager";
import { useState } from "react";
import useSWR from "swr";
import { Plus, Trash1, Pencil1, LabelPercent1 } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { TextInput, NumberInput, Select, Switch, DateTimeInput } from "@/components/ui/FormFields";
import { useForm } from "@/lib/useForm";
import { useNotifications } from "@/lib/toast";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

type DiscountType = "percent" | "flat";

interface PromoCode {
    id: string;
    code: string;
    discountType: DiscountType;
    discountValue: number;
    active: boolean;
    maxUses: number | null;
    usedCount: number;
    expiresAt: string | null;
    createdAt: string;
}

interface FormValues {
    code: string;
    discountType: DiscountType;
    discountValue: number;
    active: boolean;
    maxUses: number | "";
    expiresAt: Date | null;
}

function Badge({ children, color, onClick }: { children: React.ReactNode; color: string; onClick?: () => void }) {
    return (
        <span
            className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5 cursor-pointer text-white"
            style={{ backgroundColor: color }}
            onClick={onClick}
        >
            {children}
        </span>
    );
}

function PromoFormModal({
    opened,
    onClose,
    token,
    onSaved,
    editing,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    onSaved: () => void;
    editing: PromoCode | null;
}) {
    const [saving, setSaving] = useState(false);
    const notifications = useNotifications();
    const form = useForm<FormValues>({
        initialValues: {
            code: editing?.code || "",
            discountType: editing?.discountType || "percent",
            discountValue: editing?.discountValue || 10,
            active: editing?.active ?? true,
            maxUses: editing?.maxUses ?? "",
            expiresAt: editing?.expiresAt ? new Date(editing.expiresAt) : null,
        },
        validate: {
            code: (v) => (!editing && v.trim().length < 3 ? "Code must be at least 3 characters" : null),
            discountValue: (v, values) =>
                v <= 0 ? "Must be greater than 0" : values.discountType === "percent" && v > 100 ? "Percent can't exceed 100" : null,
        },
    });

    const handleSubmit = async (values: FormValues) => {
        setSaving(true);
        try {
            const body: any = {
                discountType: values.discountType,
                discountValue: values.discountValue,
                active: values.active,
                maxUses: values.maxUses === "" ? null : values.maxUses,
                expiresAt: values.expiresAt ? values.expiresAt.toISOString() : null,
            };
            if (!editing) body.code = values.code;

            await apiFetch(editing ? `/admin/promo-codes/${editing.id}` : "/admin/promo-codes", token, {
                method: editing ? "PATCH" : "POST",
                body: JSON.stringify(body),
            });
            notifications.show({ title: "Saved", message: "Promo code saved.", color: "teal" });
            form.reset();
            onSaved();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title={editing ? "Edit promo code" : "New promo code"} size="md" placement="drawer">
            <form onSubmit={form.onSubmit(handleSubmit)}>
                <div className="flex flex-col gap-3">
                    <TextInput
                        label="Code"
                        placeholder="e.g. WELCOME10"
                        required
                        disabled={!!editing}
                        description={editing ? "Codes can't be renamed after creation - delete and recreate instead." : "Stored uppercase automatically."}
                        {...form.getInputProps("code")}
                    />
                    <div className="flex gap-3">
                        <Select
                            label="Discount type"
                            data={[
                                { value: "percent", label: "Percent off" },
                                { value: "flat", label: "Flat ₹ off" },
                            ]}
                            className="flex-1"
                            {...form.getInputProps("discountType")}
                        />
                        <NumberInput
                            label={form.values.discountType === "percent" ? "Percent (1-100)" : "Amount (₹)"}
                            min={1}
                            max={form.values.discountType === "percent" ? 100 : undefined}
                            className="flex-1"
                            {...form.getInputProps("discountValue")}
                        />
                    </div>
                    <div className="flex gap-3">
                        <NumberInput
                            label="Max uses"
                            min={1}
                            className="flex-1"
                            {...form.getInputProps("maxUses")}
                        />
                        <DateTimeInput
                            label="Expires at"
                            placeholder="Never"
                            clearable
                            className="flex-1"
                            {...form.getInputProps("expiresAt")}
                        />
                    </div>
                    <Switch
                        label="Active"
                        checked={form.values.active}
                        onChange={(checked) => form.setFieldValue("active", checked)}
                    />
                    <div className="screen-actions">
                        <Button variant="outline" color="gray" type="button" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" loading={saving}>
                            Save
                        </Button>
                    </div>
                </div>
            </form>
        </Modal>
    );
}

export default function PromoCodesPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const notifications = useNotifications();
    const [form, setForm] = useScreen<PromoCode | "new" | null>("promo", null, (id) => promoCodes.find((x) => x.id === id));
    const modalOpen = !!form, editing = form === "new" ? null : form;

    const { data, isLoading, mutate } = useSWR(token ? ["/admin/promo-codes", token] : null, swrFetcher);
    const promoCodes: PromoCode[] = data?.promoCodes || [];

    const handleDelete = async (id: string) => {
        try {
            await apiFetch(`/admin/promo-codes/${id}`, token, { method: "DELETE" });
            notifications.show({ title: "Deleted", message: "Promo code removed.", color: "teal" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const toggleActive = async (promo: PromoCode) => {
        try {
            await apiFetch(`/admin/promo-codes/${promo.id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ active: !promo.active }),
            });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const isExpired = (promo: PromoCode) => promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now();
    const isExhausted = (promo: PromoCode) => promo.maxUses !== null && promo.usedCount >= promo.maxUses;

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1280px] mx-auto">
                <div className="flex items-start justify-between gap-4 mb-6">
                    <p className="text-sm text-slate-500">
                        Discount codes students can apply when they pay their fees - percent or flat
                        ₹ off the cart, with an optional usage cap and expiry.
                    </p>
                    <Button leftSection={<Plus size={16} />} onClick={() => { setForm("new"); }} className="shrink-0">
                        New Code
                    </Button>
                </div>

                {isLoading && (
                    <div className="flex justify-center py-12">
                        <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                    </div>
                )}

                {!isLoading && promoCodes.length === 0 && (
                    <div className="rounded-2xl p-8 bg-[var(--surface-card)] border border-[var(--border)] text-center">
                        <p className="text-slate-500">No promo codes yet - create one above.</p>
                    </div>
                )}

                {!isLoading && promoCodes.length > 0 && (
                    <Paged rows={promoCodes} size={12}>{(promoCodes) => (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[var(--border)] text-left">
                                    <th className="px-4 py-3 font-medium text-slate-500">Code</th>
                                    <th className="px-4 py-3 font-medium text-slate-500">Discount</th>
                                    <th className="px-4 py-3 font-medium text-slate-500">Usage</th>
                                    <th className="px-4 py-3 font-medium text-slate-500">Expires</th>
                                    <th className="px-4 py-3 font-medium text-slate-500">Status</th>
                                    <th className="px-4 py-3"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {promoCodes.map((p) => {
                                    const expired = isExpired(p);
                                    const exhausted = isExhausted(p);
                                    return (
                                        <tr key={p.id} className="border-b border-[var(--border)] last:border-0">
                                            <td className="px-4 py-3">
                                                <span className="font-bold text-[var(--text-primary)]">{p.code}</span>
                                            </td>
                                            <td className="px-4 py-3">
                                                {p.discountType === "percent" ? `${p.discountValue}% off` : `₹${p.discountValue} off`}
                                            </td>
                                            <td className="px-4 py-3">
                                                {p.usedCount}
                                                {p.maxUses !== null ? ` / ${p.maxUses}` : " (unlimited)"}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className={expired ? "text-red-600" : "text-slate-500"}>
                                                    {p.expiresAt ? new Date(p.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Never"}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                <Tooltip label={p.active ? "Click to deactivate" : "Click to activate"}>
                                                    <Badge
                                                        color={!p.active ? "#64748B" : expired || exhausted ? "#F87B1B" : "#059669"}
                                                        onClick={() => toggleActive(p)}
                                                    >
                                                        {!p.active ? "Inactive" : expired ? "Expired" : exhausted ? "Exhausted" : "Active"}
                                                    </Badge>
                                                </Tooltip>
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => { setForm(p); }}
                                                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                                                        aria-label="Edit"
                                                    >
                                                        <Pencil1 size={16} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(p.id)}
                                                        className="rounded-lg p-1.5 hover:bg-red-50"
                                                        style={{ color: "#DC2626" }}
                                                        aria-label="Delete"
                                                    >
                                                        <Trash1 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    )}</Paged>
                )}
            </div>

            <PromoFormModal
                opened={modalOpen}
                onClose={() => setForm(null)}
                token={token}
                editing={editing}
                onSaved={() => {
                    setForm(null);
                    mutate();
                }}
            />
        </div>
    );
}
