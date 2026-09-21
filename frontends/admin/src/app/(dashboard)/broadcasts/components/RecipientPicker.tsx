"use client";

import { useEffect } from "react";
import useSWR from "swr";
import { SegmentedControl, TextInput, Select } from "@/components/ui/FormFields";
import { ManagementTable } from "@/components/ManagementTable";
import { OptionSelect } from "@/components/OptionMultiSelect";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";

export type TargetRole = "STUDENT" | "TEACHER" | "ADMIN";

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
    { label: "Students", value: "STUDENT" },
    { label: "Teachers", value: "TEACHER" },
    { label: "Admins", value: "ADMIN" },
];

const fetcher = ([url, token]: [string, string]) => apiFetch(url, token);

export function RecipientPicker({
    role, onRoleChange, filters, onFiltersChange, selectedIds, onSelectionChange, onRecipientsChange,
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
    const batchOptions = (batchesData?.batches || []).map((b: any) => ({ value: b.id, label: `${b.name} (${b.subject} - ${b.grade})` }));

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
        <div className="flex flex-col gap-4">
            <SegmentedControl fullWidth value={role} onChange={handleRoleChange} data={ROLE_OPTIONS} />

            {role !== "ADMIN" && (
                <div className="flex flex-wrap gap-3">
                    {role === "STUDENT" && (
                        <OptionSelect
                            type="grade"
                            label="Grade"
                            value={filters.grade || ""}
                            onChange={(v) => onFiltersChange({ ...filters, grade: v || undefined })}
                            placeholder="Any grade"
                        />
                    )}
                    {(role === "STUDENT" || role === "TEACHER") && (
                        <TextInput
                            label="City"
                            placeholder="Any city"
                            value={filters.city || ""}
                            onChange={(v) => onFiltersChange({ ...filters, city: v || undefined })}
                            className="flex-1 min-w-[180px]"
                        />
                    )}
                    {role === "STUDENT" && (
                        <Select
                            label="Batch"
                            placeholder="Any batch"
                            clearable
                            data={batchOptions}
                            value={filters.batchId || null}
                            onChange={(v) => onFiltersChange({ ...filters, batchId: v || undefined })}
                            className="flex-1 min-w-[220px]"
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
                </div>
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
                    { key: "name", label: "Name", render: (r) => <span className="text-sm font-medium">{r.name}</span> },
                    { key: "email", label: "Email", render: (r) => <span className="text-sm text-slate-500">{r.email}</span> },
                    ...(role === "STUDENT" ? [{ key: "grade", label: "Grade", render: (r: Recipient) => <span className="text-sm">{r.extra.grade || "-"}</span> }] : []),
                    ...(role === "TEACHER" ? [{ key: "subjects", label: "Subjects", render: (r: Recipient) => <span className="text-sm">{r.extra.subjects || "-"}</span> }] : []),
                ]}
            />
        </div>
    );
}
