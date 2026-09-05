"use client";
import { useState } from "react";
import useSWR from "swr";
import { PageShell } from "@/components/PageShell";
import {
    IconTicket,
    IconPlus,
    IconTrash,
    IconPencil,
} from "@tabler/icons-react";
import {
    Button,
    Group,
    Stack,
    Text,
    Loader,
    ActionIcon,
    Table,
    Badge,
    Modal,
    TextInput,
    NumberInput,
    Select,
    Switch,
    Tooltip,
} from "@mantine/core";
import { DateTimePicker } from "@mantine/dates";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";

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
        <Modal opened={opened} onClose={onClose} title={editing ? "Edit Promo Code" : "New Promo Code"} radius={radii.lg} centered>
            <form onSubmit={form.onSubmit(handleSubmit)}>
                <Stack gap="sm">
                    <TextInput
                        label="Code"
                        placeholder="e.g. WELCOME10"
                        required
                        disabled={!!editing}
                        description={editing ? "Codes can't be renamed after creation - delete and recreate instead." : "Stored uppercase automatically."}
                        {...form.getInputProps("code")}
                    />
                    <Group grow>
                        <Select
                            label="Discount type"
                            data={[
                                { value: "percent", label: "Percent off" },
                                { value: "flat", label: "Flat ₹ off" },
                            ]}
                            allowDeselect={false}
                            {...form.getInputProps("discountType")}
                        />
                        <NumberInput
                            label={form.values.discountType === "percent" ? "Percent (1-100)" : "Amount (₹)"}
                            min={1}
                            max={form.values.discountType === "percent" ? 100 : undefined}
                            required
                            {...form.getInputProps("discountValue")}
                        />
                    </Group>
                    <Group grow>
                        <NumberInput
                            label="Max uses"
                            placeholder="Unlimited"
                            min={1}
                            {...form.getInputProps("maxUses")}
                        />
                        <DateTimePicker
                            label="Expires at"
                            placeholder="Never"
                            clearable
                            {...form.getInputProps("expiresAt")}
                        />
                    </Group>
                    <Switch
                        label="Active"
                        checked={form.values.active}
                        onChange={(e) => form.setFieldValue("active", e.currentTarget.checked)}
                    />
                    <Group justify="flex-end" mt="md">
                        <Button variant="light" color="gray" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" loading={saving} color="var(--primary)">
                            Save
                        </Button>
                    </Group>
                </Stack>
            </form>
        </Modal>
    );
}

export default function PromoCodesPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<PromoCode | null>(null);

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
        <PageShell
            title="Promo Codes"
            icon={<IconTicket size={20} />}
            actions={
                <Button leftSection={<IconPlus size={16} />} color="var(--primary)" onClick={() => { setEditing(null); setModalOpen(true); }}>
                    New Code
                </Button>
            }
        >
            <div className="flex-1 p-6 w-full max-w-[1100px] mx-auto">
                <Text size="sm" c="dimmed" mb="lg">
                    Discount codes students can apply at checkout on the course-selection page - percent or flat
                    ₹ off the cart, with an optional usage cap and expiry.
                </Text>

                {isLoading && (
                    <div className="flex justify-center py-12">
                        <Loader color="blue" />
                    </div>
                )}

                {!isLoading && promoCodes.length === 0 && (
                    <div className="rounded-2xl p-8 bg-[var(--surface-card)] border border-[var(--border)] text-center">
                        <Text c="dimmed">No promo codes yet - create one above.</Text>
                    </div>
                )}

                {!isLoading && promoCodes.length > 0 && (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
                        <Table verticalSpacing="sm" horizontalSpacing="md">
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>Code</Table.Th>
                                    <Table.Th>Discount</Table.Th>
                                    <Table.Th>Usage</Table.Th>
                                    <Table.Th>Expires</Table.Th>
                                    <Table.Th>Status</Table.Th>
                                    <Table.Th></Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {promoCodes.map((p) => {
                                    const expired = isExpired(p);
                                    const exhausted = isExhausted(p);
                                    return (
                                        <Table.Tr key={p.id}>
                                            <Table.Td>
                                                <Text fw={700} className="text-[var(--text-primary)]">
                                                    {p.code}
                                                </Text>
                                            </Table.Td>
                                            <Table.Td>
                                                {p.discountType === "percent" ? `${p.discountValue}% off` : `₹${p.discountValue} off`}
                                            </Table.Td>
                                            <Table.Td>
                                                {p.usedCount}
                                                {p.maxUses !== null ? ` / ${p.maxUses}` : " (unlimited)"}
                                            </Table.Td>
                                            <Table.Td>
                                                <Text size="sm" c={expired ? "red" : "dimmed"}>
                                                    {p.expiresAt ? new Date(p.expiresAt).toLocaleDateString() : "Never"}
                                                </Text>
                                            </Table.Td>
                                            <Table.Td>
                                                <Tooltip label={p.active ? "Click to deactivate" : "Click to activate"}>
                                                    <Badge
                                                        variant="light"
                                                        color={!p.active ? "gray" : expired || exhausted ? "orange" : "teal"}
                                                        style={{ cursor: "pointer" }}
                                                        onClick={() => toggleActive(p)}
                                                    >
                                                        {!p.active ? "Inactive" : expired ? "Expired" : exhausted ? "Exhausted" : "Active"}
                                                    </Badge>
                                                </Tooltip>
                                            </Table.Td>
                                            <Table.Td>
                                                <Group gap={4} wrap="nowrap" justify="flex-end">
                                                    <ActionIcon variant="light" color="gray" onClick={() => { setEditing(p); setModalOpen(true); }}>
                                                        <IconPencil size={16} />
                                                    </ActionIcon>
                                                    <ActionIcon variant="light" color="red" onClick={() => handleDelete(p.id)}>
                                                        <IconTrash size={16} />
                                                    </ActionIcon>
                                                </Group>
                                            </Table.Td>
                                        </Table.Tr>
                                    );
                                })}
                            </Table.Tbody>
                        </Table>
                    </div>
                )}
            </div>

            <PromoFormModal
                opened={modalOpen}
                onClose={() => setModalOpen(false)}
                token={token}
                editing={editing}
                onSaved={() => {
                    setModalOpen(false);
                    mutate();
                }}
            />
        </PageShell>
    );
}
