"use client";
import { useScreen } from "@/hooks/useScreen";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, TEACHER_PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import type { TeacherPayment } from "./PaymentRow";
import { PaymentActionModal } from "./PaymentActionModal";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const STATUS_FILTERS = [
    { value: "all", label: "All statuses" },
    { value: "requested", label: "Requested" },
    { value: "approved", label: "Approved" },
    { value: "paid", label: "Paid" },
    { value: "rejected", label: "Rejected" },
];

// Read-mostly ledger of pre-payroll teacher payment requests. Teachers can no
// longer raise these; anything still requested/approved can be settled here.
export function LegacyTab({ token, highlightId }: { token: string; highlightId?: string }) {
    const [statusFilter, setStatusFilter] = useState("all");
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/teacher-payments${statusFilter === "all" ? "" : `?status=${statusFilter}`}`, token] : null,
        fetcher,
    );
    const payments: TeacherPayment[] = data?.payments || [];
    const [selected, setSelected] = useScreen<TeacherPayment | null>("payment", null, (id) => payments.find((x) => x.id === id));

    useEffect(() => {
        if (!highlightId || payments.length === 0) return;
        const match = payments.find((p) => p.id === highlightId);
        if (match) setSelected(match);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, payments.length]);

    const columns: ManagementTableColumn<TeacherPayment>[] = [
        {
            key: "teacher", label: "Teacher",
            render: (p) => (
                <div>
                    <p className="text-sm font-semibold truncate">{p.teacherName || "Unknown"}</p>
                    <p className="text-xs truncate text-[var(--text-muted)]">{p.teacherEmail}</p>
                </div>
            ),
        },
        {
            key: "batch", label: "Batch",
            render: (p) => (
                <div>
                    <p className="text-sm">{p.batchName}</p>
                    <p className="text-xs text-[var(--text-muted)]">{new Date(p.periodStart).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} – {new Date(p.periodEnd).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
            ),
        },
        {
            key: "amount", label: "Amount",
            render: (p) => (
                <span className="text-sm font-medium">
                    ₹{(p.approvedAmount ?? p.requestedAmount).toLocaleString("en-IN")}
                    {p.approvedAmount != null && p.approvedAmount !== p.requestedAmount && (
                        <span className="text-xs line-through ml-1 text-[var(--text-muted)]">₹{p.requestedAmount.toLocaleString("en-IN")}</span>
                    )}
                </span>
            ),
        },
        { key: "status", label: "Status", render: (p) => <Chip tone={TEACHER_PAYMENT_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip> },
        { key: "requestedAt", label: "Requested", render: (p) => new Date(p.requestedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
        {
            key: "actions", label: "",
            render: (p) => (
                <div className="flex justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => setSelected(p)}>
                        {p.status === "requested" || p.status === "approved" ? "Review" : "View"}
                    </Button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] max-w-2xl">
                    Older per-batch payment requests, kept for history. Teachers now get monthly payslips instead; any request still open can be settled here.
                </p>
            <ManagementTable
                rows={payments}
                columns={columns}
                getId={(p) => p.id}
                getSearchText={(p) => `${p.teacherName || ""} ${p.teacherEmail || ""} ${p.batchName}`}
                searchPlaceholder="Search by teacher or batch..."
                emptyMessage="No legacy payments found."
                highlightId={highlightId}
                isLoading={isLoading}
                toolbar={<Select value={statusFilter} onChange={(v) => setStatusFilter(v || "all")} data={STATUS_FILTERS} style={{ width: 180 }} />}
            />
            <PaymentActionModal key={selected?.id ?? "none"} payment={selected} token={token} onClose={() => setSelected(null)} onUpdated={mutate} />
        </div>
    );
}
