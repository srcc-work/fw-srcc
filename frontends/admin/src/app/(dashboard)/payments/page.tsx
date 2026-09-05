"use client";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { IconWallet, IconClockDollar, IconReceipt2, IconCalendarDollar, IconAlertTriangle, IconDownload, IconBellRinging } from "@tabler/icons-react";
import { Text, Badge, Select, Group, SimpleGrid, Paper, Title, Center, useMantineColorScheme, Button, ActionIcon, Tooltip, Tabs, Stack } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { TrendChart } from "@/components/charts/TrendChart";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { colors } from "@/theme/tokens";
import TeacherPayoutsTab from "./components/TeacherPayoutsTab";
import PaymentDetailModal from "./components/PaymentDetailModal";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PaymentRow {
    id: string;
    batchId: string;
    amount: number;
    status: "pending" | "paid" | "failed" | "refunded";
    createdAt: string;
    paidAt: string | null;
    razorpayOrderId: string | null;
    razorpayPaymentId: string | null;
    batch: { name: string; subject: string; grade: string };
    student: { id: string; name: string; email: string };
}

const STATUS_COLOR: Record<PaymentRow["status"], string> = {
    paid: "teal",
    pending: "yellow",
    failed: "red",
    refunded: "gray",
};

function monthKey(d: Date) {
    return d.toLocaleString("en-US", { month: "short", year: "2-digit" });
}

export default function PaymentsPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";
    const { data, isLoading } = useSWR(
        token ? ["/admin/payments", token] : null,
        swrFetcher,
    );

    const payments: PaymentRow[] = data?.payments || [];
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
    const [reminding, setReminding] = useState<string | null>(null);
    const [selected, setSelected] = useState<PaymentRow | null>(null);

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
            new Date(p.createdAt).toLocaleDateString(),
            p.paidAt ? new Date(p.paidAt).toLocaleDateString() : "",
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
                    <Group gap={6} wrap="nowrap">
                        <Text fw={600} size="sm" truncate>
                            {p.student?.name}
                        </Text>
                        {p.student?.id && (
                            <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace", flexShrink: 0 }}>
                                ID {shortId(p.student.id)}
                            </Badge>
                        )}
                    </Group>
                    <Text size="xs" c="dimmed">
                        {p.student?.email}
                    </Text>
                </div>
            ),
        },
        {
            key: "batch",
            label: "Batch",
            render: (p) => (
                <div>
                    <Text size="sm">{p.batch?.name}</Text>
                    <Text size="xs" c="dimmed">
                        {p.batch?.subject} · {p.batch?.grade}
                    </Text>
                </div>
            ),
        },
        {
            key: "amount",
            label: "Amount",
            render: (p) => <Text fw={600}>₹{p.amount.toLocaleString("en-IN")}</Text>,
        },
        {
            key: "status",
            label: "Status",
            render: (p) => (
                <Badge color={STATUS_COLOR[p.status]} variant="light" size="sm">
                    {p.status}
                </Badge>
            ),
        },
        {
            key: "createdAt",
            label: "Created",
            render: (p) => new Date(p.createdAt).toLocaleDateString(),
        },
        {
            key: "paidAt",
            label: "Paid At",
            render: (p) => (p.paidAt ? new Date(p.paidAt).toLocaleDateString() : "-"),
        },
        {
            key: "actions",
            label: "",
            render: (p) => (
                <Group gap="xs" wrap="nowrap" justify="flex-end">
                    <Button size="xs" variant="light" color="gray" onClick={() => setSelected(p)}>
                        View
                    </Button>
                    {(p.status === "failed" || p.status === "pending") && (
                        <Tooltip label="Send retry reminder to student">
                            <Button
                                size="xs"
                                variant="light"
                                color="orange"
                                loading={reminding === p.id}
                                leftSection={<IconBellRinging size={12} />}
                                onClick={() => handleRemind(p.id)}
                            >
                                Retry Link
                            </Button>
                        </Tooltip>
                    )}
                </Group>
            ),
        },
    ];

    return (
        <PageShell title="Payments" icon={<IconWallet size={20} />}>
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
            <Tabs defaultValue="student">
                <Tabs.List>
                    <Tabs.Tab value="student">Student Payments</Tabs.Tab>
                    <Tabs.Tab value="teacher">Teacher Payouts</Tabs.Tab>
                </Tabs.List>
                <Tabs.Panel value="student" pt="md">
                {isLoading ? (
                    <Text c="dimmed" size="sm">
                        Loading payments...
                    </Text>
                ) : (
                    <Stack gap="lg">
                        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
                            <StatCard
                                label="Total Collected"
                                value={`₹${stats.totalCollected.toLocaleString("en-IN")}`}
                                hint="All-time paid"
                                icon={<IconWallet size={20} />}
                                delay={0.05}
                            />
                            <StatCard
                                label="Pending Payments"
                                value={`₹${stats.totalPending.toLocaleString("en-IN")}`}
                                hint="Awaiting payment"
                                icon={<IconClockDollar size={20} />}
                                delay={0.1}
                            />
                            <StatCard
                                label="This Month"
                                value={`₹${stats.thisMonth.toLocaleString("en-IN")}`}
                                hint="Collected this month"
                                icon={<IconCalendarDollar size={20} />}
                                delay={0.15}
                            />
                            <StatCard
                                label="Failed / Refunded"
                                value={`₹${stats.failedAmount.toLocaleString("en-IN")}`}
                                hint={`${stats.failedRate.toFixed(1)}% of transactions`}
                                icon={<IconAlertTriangle size={20} />}
                                delay={0.2}
                            />
                        </SimpleGrid>

                        <Paper
                            p="lg"
                            radius="md"
                            style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}
                        >
                            <Title order={4} mb="sm">
                                Revenue Trend - Last 6 Months
                            </Title>
                            {stats.totalCollected > 0 ? (
                                <TrendChart
                                    data={trend}
                                    dataKey="month"
                                    series={[{ name: "Revenue", color: "teal.6" }]}
                                    h={220}
                                    valueFormatter={(v) => `₹${v.toLocaleString("en-IN")}`}
                                    yAxisProps={{ width: 76 }}
                                    areaChartProps={{ margin: { top: 10, right: 16, left: 0, bottom: 0 } }}
                                />
                            ) : (
                                <Center h={220}>
                                    <Text c="dimmed" size="sm">
                                        No revenue collected yet.
                                    </Text>
                                </Center>
                            )}
                        </Paper>

                        <Group justify="space-between" align="flex-start" wrap="wrap">
                            <Text fw={600} mt={6}>Payments</Text>
                            <Group gap="sm" wrap="wrap">
                                <Select
                                    label="Status"
                                    value={statusFilter}
                                    onChange={(v) => setStatusFilter(v || "all")}
                                    data={[
                                        { value: "all", label: "All" },
                                        { value: "paid", label: "Paid" },
                                        { value: "pending", label: "Pending" },
                                        { value: "failed", label: "Failed" },
                                        { value: "refunded", label: "Refunded" },
                                    ]}
                                    w={140}
                                />
                                <DatePickerInput
                                    type="range"
                                    label="Date Range"
                                    placeholder="Pick a date range"
                                    value={dateRange}
                                    onChange={(v) => setDateRange(v as [Date | null, Date | null])}
                                    clearable
                                    w={220}
                                />
                                <Button
                                    variant="light"
                                    color="var(--primary)"
                                    leftSection={<IconDownload size={16} />}
                                    onClick={handleExport}
                                >
                                    Export
                                </Button>
                            </Group>
                        </Group>

                        <ManagementTable
                            rows={filtered}
                            columns={columns}
                            getId={(p) => p.id}
                            getSearchText={(p) => `${p.student?.name} ${p.student?.email} ${p.batch?.name} ${p.student?.id ? shortId(p.student.id) : ""}`}
                            searchPlaceholder="Search by student or batch..."
                            emptyMessage="No payments found."
                        />
                    </Stack>
                )}
                </Tabs.Panel>
                <Tabs.Panel value="teacher" pt="md">
                    {token ? <TeacherPayoutsTab token={token} /> : null}
                </Tabs.Panel>
            </Tabs>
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
        </PageShell>
    );
}
