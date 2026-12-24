"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { Wallet2, ClockThree, CalendarTime, InfoTriangle, Download1, Bell2 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Chip, PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { TrendChart } from "@/components/charts/TrendChart";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Select, DateInput, Tabs } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { colors } from "@/theme/tokens";
import TeacherPayoutsTab from "./components/TeacherPayoutsTab";
import PaymentDetailModal from "./components/PaymentDetailModal";
import { shortId } from "@/lib/shortId";
import { useNotifications } from "@/lib/toast";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PaymentRow {
    id: string;
    batchId: string;
    amount: number;
    status: "pending" | "paid" | "failed" | "refunded";
    createdAt: string;
    paidAt: string | null;
    /** Set when this row is a fee installment; older one-off payments have none. */
    installment: number | null;
    dueDate: string | null;
    razorpayOrderId: string | null;
    razorpayPaymentId: string | null;
    batch: { name: string; subject: string; grade: string };
    student: { id: string; name: string; email: string };
}

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
    return (
        <span className="inline-flex items-center text-xs font-semibold rounded-full px-2 py-0.5 shrink-0 text-white" style={{ backgroundColor: color }}>
            {children}
        </span>
    );
}

function monthKey(d: Date) {
    return d.toLocaleString("en-US", { month: "short", year: "2-digit" });
}

export default function PaymentsPage() {
    const router = useRouter();
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const token = session?.access_token || "";
    const { data, isLoading } = useSWR(
        token ? ["/admin/payments", token] : null,
        swrFetcher,
    );

    const payments: PaymentRow[] = data?.payments || [];
    const [activeTab, setActiveTab] = useState("student");
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
    const [reminding, setReminding] = useState<string | null>(null);
    const [selected, setSelected] = useScreen<PaymentRow | null>("fee", null);

    const filtered = useMemo(() => {
        return payments.filter((p) => {
            if (statusFilter !== "all" && p.status !== statusFilter) return false;
            if (dateRange[0] && new Date(p.createdAt) < dateRange[0]) return false;
            if (dateRange[1] && new Date(p.createdAt) > dateRange[1]) return false;
            return true;
        });
    }, [payments, statusFilter, dateRange]);

    const stats = useMemo(() => {
        const now = new Date();
        const totalCollected = payments.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount, 0);
        const totalPending = payments.filter((p) => p.status === "pending").reduce((s, p) => s + p.amount, 0);
        const thisMonth = payments
            .filter((p) => p.status === "paid" && p.paidAt && new Date(p.paidAt).getMonth() === now.getMonth() && new Date(p.paidAt).getFullYear() === now.getFullYear())
            .reduce((s, p) => s + p.amount, 0);
        const failedOrRefunded = payments.filter((p) => p.status === "failed" || p.status === "refunded");
        const failedAmount = failedOrRefunded.reduce((s, p) => s + p.amount, 0);
        const failedRate = payments.length > 0 ? (failedOrRefunded.length / payments.length) * 100 : 0;
        return { totalCollected, totalPending, count: payments.length, thisMonth, failedAmount, failedRate };
    }, [payments]);

    const handleRemind = async (paymentId: string) => {
        if (!token) return;
        setReminding(paymentId);
        try {
            const res = await apiFetch(`/admin/payments/${paymentId}/remind`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Reminder sent", message: "The student has been notified to retry payment.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setReminding(null);
        }
    };

    const handleExport = () => {
        const header = ["Student Name", "Student Email", "Batch", "Subject", "Grade", "Amount", "Status", "Created", "Paid At"];
        const rows = filtered.map((p) => [
            p.student?.name || "",
            p.student?.email || "",
            p.batch?.name || "",
            p.batch?.subject || "",
            p.batch?.grade || "",
            p.amount,
            p.status,
            new Date(p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
            p.paidAt ? new Date(p.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "",
        ]);
        const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const trend = useMemo(() => {
        const now = new Date();
        const buckets = new Map<string, number>();
        for (let i = 0; i < 6; i++) {
            buckets.set(monthKey(new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)), 0);
        }
        for (const p of payments) {
            if (p.status !== "paid" || !p.paidAt) continue;
            const key = monthKey(new Date(p.paidAt));
            if (buckets.has(key)) buckets.set(key, (buckets.get(key) || 0) + p.amount);
        }
        return Array.from(buckets.entries()).map(([month, Revenue]) => ({ month, Revenue }));
    }, [payments]);

    const columns: ManagementTableColumn<PaymentRow>[] = [
        {
            key: "student",
            label: "Student",
            render: (p) => (
                <div>
                    <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold truncate">{p.student?.name}</span>
                        {p.student?.id && <Badge color="#64748B">ID {shortId(p.student.id)}</Badge>}
                    </div>
                    <p className="text-xs" style={{ color: c.textMuted }}>{p.student?.email}</p>
                </div>
            ),
        },
        {
            key: "batch",
            label: "Batch",
            render: (p) => (
                <div>
                    <p className="text-sm">{p.batch?.name}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{p.batch?.subject} · {p.batch?.grade}{p.installment ? ` · Installment ${p.installment}` : ""}</p>
                </div>
            ),
        },
        {
            key: "amount",
            label: "Amount",
            render: (p) => <span className="font-semibold">₹{p.amount.toLocaleString("en-IN")}</span>,
        },
        {
            key: "status",
            label: "Status",
            render: (p) => <Chip tone={PAYMENT_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip>,
        },
        {
            key: "createdAt",
            label: "Due",
            render: (p) => new Date(p.dueDate ?? p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
        },
        {
            key: "paidAt",
            label: "Paid At",
            render: (p) => (p.paidAt ? new Date(p.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-"),
        },
        {
            key: "actions",
            label: "",
            render: (p) => p.installment ? (
                <div className="flex justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => router.push("/fees")}>Fee plan</Button>
                </div>
            ) : (
                <div className="flex items-center gap-1.5 justify-end">
                    <Button size="xs" variant="outline" color="gray" onClick={() => setSelected(p)}>View</Button>
                    {(p.status === "failed" || p.status === "pending") && (
                        <Tooltip label="Send retry reminder to student">
                            <Button
                                size="xs"
                                variant="outline"
                                color={colors.secondary}
                                loading={reminding === p.id}
                                leftSection={<Bell2 size={12} />}
                                onClick={() => handleRemind(p.id)}
                            >
                                Retry Link
                            </Button>
                        </Tooltip>
                    )}
                </div>
            ),
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                <Tabs
                    value={activeTab}
                    onChange={setActiveTab}
                    items={[
                        { value: "student", label: "Student Payments" },
                        { value: "teacher", label: "Teacher Payouts" },
                    ]}
                />
                {activeTab === "student" && (
                    <div className="pt-4">
                        {isLoading ? (
                            <p className="text-sm" style={{ color: c.textMuted }}>Loading payments...</p>
                        ) : (
                            <div className="flex flex-col gap-5">
                                <StatStrip>
                                    <StatCard label="Total Collected" value={`₹${stats.totalCollected.toLocaleString("en-IN")}`} hint="All-time paid" icon={<Wallet2 size={20} />} />
                                    <StatCard label="Pending Payments" value={`₹${stats.totalPending.toLocaleString("en-IN")}`} hint="Awaiting payment" icon={<ClockThree size={20} />} />
                                    <StatCard label="This Month" value={`₹${stats.thisMonth.toLocaleString("en-IN")}`} hint="Collected this month" icon={<CalendarTime size={20} />} />
                                    <StatCard label="Failed / Refunded" value={`₹${stats.failedAmount.toLocaleString("en-IN")}`} hint={`${stats.failedRate.toFixed(1)}% of transactions`} icon={<InfoTriangle size={20} />} />
                                </StatStrip>

                                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
                                    <ManagementTable
                                        rows={filtered}
                                        columns={columns}
                                        getId={(p) => p.id}
                                        getSearchText={(p) => `${p.student?.name} ${p.student?.email} ${p.batch?.name} ${p.student?.id ? shortId(p.student.id) : ""}`}
                                        searchPlaceholder="Search by student or batch..."
                                        emptyMessage="No payments found."
                                        isLoading={isLoading}
                                        toolbar={
                                            <>
                                                <Select
                                                    value={statusFilter}
                                                    onChange={(v) => setStatusFilter(v || "all")}
                                                    data={[
                                                        { value: "all", label: "All statuses" },
                                                        { value: "paid", label: "Paid" },
                                                        { value: "pending", label: "Pending" },
                                                        { value: "failed", label: "Failed" },
                                                        { value: "refunded", label: "Refunded" },
                                                    ]}
                                                    style={{ width: 140 }}
                                                />
                                                <DateInput value={dateRange[0]} onChange={(v) => setDateRange([v, dateRange[1]])} className="w-[168px]" />
                                                <DateInput value={dateRange[1]} onChange={(v) => setDateRange([dateRange[0], v])} className="w-[168px]" />
                                                <Button size="xs" variant="outline" color="primary" leftSection={<Download1 size={14} />} onClick={handleExport}>
                                                    Export
                                                </Button>
                                            </>
                                        }
                                    />

                                    <div className="flex flex-col gap-5 min-w-0">
                                        <div className="rounded-2xl p-5" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                            <p className="text-sm font-semibold mb-2" style={{ color: c.textPrimary }}>Collected - last 6 months</p>
                                            {stats.totalCollected > 0 ? (
                                                <TrendChart
                                                    data={trend}
                                                    dataKey="month"
                                                    series={[{ name: "Revenue", color: "#11224E" }]}
                                                    h={200}
                                                    valueFormatter={(v) => `₹${v.toLocaleString("en-IN")}`}
                                                />
                                            ) : (
                                                <div className="flex items-center justify-center" style={{ height: 200 }}>
                                                    <p className="text-sm" style={{ color: c.textMuted }}>No revenue collected yet.</p>
                                                </div>
                                            )}
                                        </div>
                                        <div className="rounded-2xl p-5" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                            <p className="text-sm font-semibold mb-3" style={{ color: c.textPrimary }}>By status</p>
                                            <ul className="flex flex-col gap-2">
                                                {(["paid", "pending", "failed", "refunded"] as const).map((st) => (
                                                    <li key={st} className="flex items-center justify-between">
                                                        <Chip tone={PAYMENT_STATUS_TONE[st] ?? "neutral"}>{st}</Chip>
                                                        <span className="text-sm font-semibold tabular-nums" style={{ color: c.textPrimary }}>
                                                            {payments.filter((p) => p.status === st).length}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}
                {activeTab === "teacher" && (
                    <div className="pt-4">
                        {token ? <TeacherPayoutsTab token={token} /> : null}
                    </div>
                )}
            </div>

            {selected && token && (
                <PaymentDetailModal
                    token={token}
                    paymentId={selected.id}
                    studentName={selected.student?.name || "Student"}
                    batchName={selected.batch?.name || "Batch"}
                    onClose={() => setSelected(null)}
                />
            )}
        </div>
    );
}
