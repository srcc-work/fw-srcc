"use client";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { Wallet2, HandTakingCoins, Check, ClockThree } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, TEACHER_PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { colors } from "@/theme/tokens";
import type { TeacherPayment } from "./components/PaymentRow";
import { PaymentActionModal } from "./components/PaymentActionModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const STATUS_FILTERS = [
    { value: "all", label: "All statuses" },
    { value: "requested", label: "Requested" },
    { value: "approved", label: "Approved" },
    { value: "paid", label: "Paid" },
    { value: "rejected", label: "Rejected" },
];

export default function PayrollPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";
    const searchParams = useSearchParams();
    const highlightId = searchParams.get("highlight") || undefined;

    const [statusFilter, setStatusFilter] = useState("all");
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/teacher-payments${statusFilter === "all" ? "" : `?status=${statusFilter}`}`, token] : null,
        swrFetcher,
    );
    const payments: TeacherPayment[] = data?.payments || [];
    const [selected, setSelected] = useState<TeacherPayment | null>(null);

    // Auto-open the flagged payment from a TEACHER_PAYMENT_REQUESTED notification.
    useEffect(() => {
        if (!highlightId || payments.length === 0) return;
        const match = payments.find((p) => p.id === highlightId);
        if (match) setSelected(match);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, payments.length]);

    const stats = useMemo(() => ({
        requested: payments.filter((p) => p.status === "requested").length,
        approved: payments.filter((p) => p.status === "approved").length,
        paid: payments.filter((p) => p.status === "paid").length,
        totalPaid: payments.filter((p) => p.status === "paid").reduce((sum, p) => sum + (p.approvedAmount ?? p.requestedAmount), 0),
    }), [payments]);

    const columns: ManagementTableColumn<TeacherPayment>[] = [
        {
            key: "teacher",
            label: "Teacher",
            render: (p) => (
                <div>
                    <p className="text-sm font-semibold truncate">{p.teacherName || "Unknown"}</p>
                    <p className="text-xs truncate" style={{ color: c.textMuted }}>{p.teacherEmail}</p>
                </div>
            ),
        },
        {
            key: "batch",
            label: "Batch",
            render: (p) => (
                <div>
                    <p className="text-sm">{p.batchName}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>
                        {new Date(p.periodStart).toLocaleDateString()} – {new Date(p.periodEnd).toLocaleDateString()}
                    </p>
                </div>
            ),
        },
        {
            key: "amount",
            label: "Amount",
            render: (p) => (
                <span className="text-sm font-medium">
                    ₹{(p.approvedAmount ?? p.requestedAmount).toLocaleString("en-IN")}
                    {p.approvedAmount != null && p.approvedAmount !== p.requestedAmount && (
                        <span className="text-xs line-through ml-1" style={{ color: c.textMuted }}>₹{p.requestedAmount.toLocaleString("en-IN")}</span>
                    )}
                </span>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (p) => <Chip tone={TEACHER_PAYMENT_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip>,
        },
        { key: "requestedAt", label: "Requested", render: (p) => new Date(p.requestedAt).toLocaleDateString() },
        {
            key: "actions",
            label: "",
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
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                <p className="text-sm" style={{ color: c.textMuted }}>
                    Teacher payouts are settled manually (bank/UPI transfer outside this app) - this ledger records requests, approvals, and proof of payment.
                    Batch-level payout rates are set from each batch&apos;s edit form on the Batches page.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard label="Requested" value={stats.requested} icon={<ClockThree size={20} />} delay={0.05} />
                    <StatCard label="Approved (awaiting payout)" value={stats.approved} icon={<HandTakingCoins size={20} />} delay={0.1} />
                    <StatCard label="Paid" value={stats.paid} icon={<Check size={20} />} delay={0.15} />
                    <StatCard label="Total paid out" value={`₹${stats.totalPaid.toLocaleString("en-IN")}`} icon={<Wallet2 size={20} />} delay={0.2} />
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3">
                    <p className="font-semibold" style={{ color: c.textPrimary }}>Payments</p>
                    <Select value={statusFilter} onChange={(v) => setStatusFilter(v || "all")} data={STATUS_FILTERS} style={{ width: 180 }} />
                </div>

                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading payments...</p>
                ) : (
                    <ManagementTable
                        rows={payments}
                        columns={columns}
                        getId={(p) => p.id}
                        getSearchText={(p) => `${p.teacherName || ""} ${p.teacherEmail || ""} ${p.batchName}`}
                        searchPlaceholder="Search by teacher or batch..."
                        emptyMessage="No payments found."
                        highlightId={highlightId}
                    />
                )}
            </div>

            <PaymentActionModal payment={selected} token={token} onClose={() => setSelected(null)} onUpdated={mutate} />
        </div>
    );
}
