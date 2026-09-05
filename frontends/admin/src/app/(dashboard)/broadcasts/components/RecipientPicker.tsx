"use client";

import { useEffect } from "react";
import useSWR from "swr";
import { SegmentedControl, Group, TextInput, Select, Text, Stack } from "@mantine/core";
import { IconSchool, IconChalkboard, IconUsers, IconShieldCheck } from "@tabler/icons-react";
import { ManagementTable } from "@/components/ManagementTable";
import { OptionSelect } from "@/components/OptionMultiSelect";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";

export type TargetRole = "STUDENT" | "TEACHER" | "PARENT" | "ADMIN";

export interface Recipient {
    id: string;
    name: string;
    email: string;
    extra: Record<string, string>;
}

export interface BroadcastFilters {
    city?: string;
    grade?: string;
    batchId?: string;
    subject?: string;
}

const ROLE_OPTIONS = [
    { label: "Students", value: "STUDENT", icon: IconSchool },
    { label: "Teachers", value: "TEACHER", icon: IconChalkboard },
    { label: "Parents", value: "PARENT", icon: IconUsers },
    { label: "Admins", value: "ADMIN", icon: IconShieldCheck },
];

const fetcher = ([url, token]: [string, string]) => apiFetch(url, token);

export function RecipientPicker({
    role,
    onRoleChange,
    filters,
    onFiltersChange,
    selectedIds,
    onSelectionChange,
    onRecipientsChange,
}: {
    role: TargetRole;
    onRoleChange: (role: TargetRole) => void;
    filters: BroadcastFilters;
    onFiltersChange: (filters: BroadcastFilters) => void;
    selectedIds: Set<string>;
    onSelectionChange: (ids: Set<string>) => void;
    onRecipientsChange: (recipients: Recipient[]) => void;
}) {
    const { session } = useAdmin();
    const token = session?.access_token || "";

    const params = new URLSearchParams({ role });
    if (filters.city) params.set("city", filters.city);
    if (filters.grade) params.set("grade", filters.grade);
    if (filters.batchId) params.set("batchId", filters.batchId);
    if (filters.subject) params.set("subject", filters.subject);

    const { data, isLoading } = useSWR(
        token ? [`/admin/broadcasts/recipients?${params.toString()}`, token] : null,
        fetcher,
    );
    const recipients: Recipient[] = data?.recipients || [];

    const { data: batchesData } = useSWR(
        role === "STUDENT" && token ? [`/admin/batches?approved=true&limit=200`, token] : null,
        fetcher,
    );
    const batchOptions = (batchesData?.batches || []).map((b: any) => ({ value: b.id, label: `${b.name} (${b.subject} — ${b.grade})` }));

    useEffect(() => {
        onRecipientsChange(recipients);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data]);

    const handleRoleChange = (value: string) => {
        onRoleChange(value as TargetRole);
        onFiltersChange({});
        onSelectionChange(new Set());
    };

    return (
        <Stack gap="md">
            <SegmentedControl
                fullWidth
                value={role}
                onChange={handleRoleChange}
                data={ROLE_OPTIONS.map((r) => ({
                    value: r.value,
                    label: (
                        <Group gap={6} justify="center" wrap="nowrap">
                            <r.icon size={16} />
                            <span>{r.label}</span>
                        </Group>
                    ),
                }))}
            />

            {role !== "ADMIN" && (
                <Group grow wrap="wrap">
                    {(role === "STUDENT" || role === "PARENT") && (
                        <OptionSelect
                            type="grade"
                            label="Grade"
                            value={filters.grade || ""}
                            onChange={(v) => onFiltersChange({ ...filters, grade: v || undefined })}
                            placeholder="Any grade"
                        />
                    )}
                    {(role === "STUDENT" || role === "PARENT" || role === "TEACHER") && (
                        <TextInput
                            label="City"
                            placeholder="Any city"
                            value={filters.city || ""}
                            onChange={(e) => onFiltersChange({ ...filters, city: e.currentTarget.value || undefined })}
                        />
                    )}
                    {role === "STUDENT" && (
                        <Select
                            label="Batch"
                            placeholder="Any batch"
                            searchable
                            clearable
                            data={batchOptions}
                            value={filters.batchId || null}
                            onChange={(v) => onFiltersChange({ ...filters, batchId: v || undefined })}
                        />
                    )}
                    {role === "TEACHER" && (
                        <OptionSelect
                            type="subject"
                            label="Subject"
                            value={filters.subject || ""}
                            onChange={(v) => onFiltersChange({ ...filters, subject: v || undefined })}
                            placeholder="Any subject"
                        />
                    )}
                </Group>
            )}

            <ManagementTable
                rows={recipients}
                getId={(r) => r.id}
                getSearchText={(r) => `${r.name} ${r.email}`}
                searchPlaceholder="Search by name or email..."
                emptyMessage={isLoading ? "Loading..." : "No matching recipients."}
                selectable
                selectedIds={selectedIds}
                onSelectionChange={onSelectionChange}
                columns={[
                    { key: "name", label: "Name", render: (r) => <Text size="sm" fw={500}>{r.name}</Text> },
                    { key: "email", label: "Email", render: (r) => <Text size="sm" c="dimmed">{r.email}</Text> },
                    ...(role === "STUDENT" ? [{ key: "grade", label: "Grade", render: (r: Recipient) => <Text size="sm">{r.extra.grade || "—"}</Text> }] : []),
                    ...(role === "STUDENT" || role === "PARENT" ? [] : []),
                    ...(role === "TEACHER" ? [{ key: "subjects", label: "Subjects", render: (r: Recipient) => <Text size="sm">{r.extra.subjects || "—"}</Text> }] : []),
                ]}
            />
        </Stack>
    );
}
