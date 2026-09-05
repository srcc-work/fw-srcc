"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    IconBook,
    IconCalendarEvent,
    IconSchool,
    IconLayoutDashboard,
    IconLogout,
    IconPlayerPlay,
    IconSearch,
    IconClock,
    IconSettings,
    IconUsers,
    IconFileText,
    IconTrophy,
    IconUser,
    IconPhone,
    IconMapPin,
    IconMail,
    IconChevronLeft,
    IconChevronRight,
    IconCheck,
    IconTrendingUp,
    IconStar,
    IconAlertCircle,
    IconVideo,
    IconCreditCard,
    IconChevronDown,
    IconPlayerPlay as IconMonitorPlay,
    IconList,
    IconShield,
    IconBell,
    IconBooks,
    IconCalendarTime,
    IconUsersGroup,
    IconClipboardList,
    IconWallet,
    IconWorld,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import {
    Button,
    TextInput as Input,
    ActionIcon as IconButton,
    Loader,
    Select,
    Textarea,
    Avatar,
    Badge,
    Chip,
    Menu as Dropdown,
} from "@mantine/core";
import { apiFetch } from "@/lib/portal";
import { supabase } from "@/lib/portal";
import {
    useTeacher,
    ClassItem,
    StudentItem,
    EarningItem,
    ExamItem,
    PortalUser,
} from "@/modules/teacher/TeacherContext";
import {
    PageTransition,
    formatDate,
    formatCurrency,
    getClassStatus,
} from "@/modules/teacher/components";
import { StatCard } from "@/components/ui/StatCard";
import { SimpleGrid, Table, Paper, Text as MText, Tabs } from "@mantine/core";
import WithdrawTab from "./components/WithdrawTab";
import PaymentDetailModal from "./components/PaymentDetailModal";

function downloadEarningsCsv(earnings: EarningItem[]) {
    const header = ["Date", "Batch", "Amount", "Status"];
    const rows = earnings.map((e) => [
        new Date(e.date).toISOString().slice(0, 10),
        `"${(e.classTitle || "").replace(/"/g, '""')}"`,
        e.amount,
        e.status,
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `earnings-statement-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

const BookOpen = (p: any) => <IconBooks {...p} />;
const GraduationCap = (p: any) => <IconSchool {...p} />;
const LayoutDashboard = (p: any) => <IconLayoutDashboard {...p} />;
const LogOut = (p: any) => <IconLogout {...p} />;
const Search = (p: any) => <IconSearch {...p} />;
const Settings = (p: any) => <IconSettings {...p} />;
const Users = (p: any) => <IconUsersGroup {...p} />;
const FileText = (p: any) => <IconClipboardList {...p} />;
const Trophy = (p: any) => <IconTrophy {...p} />;
const User = (p: any) => <IconUser {...p} />;
const Phone = (p: any) => <IconPhone {...p} />;
const MapPin = (p: any) => <IconMapPin {...p} />;
const Mail = (p: any) => <IconMail {...p} />;
const ChevronLeft = (p: any) => <IconChevronLeft {...p} />;
const ChevronRight = (p: any) => <IconChevronRight {...p} />;
const ChevronDown = (p: any) => <IconChevronDown {...p} />;
const Check = (p: any) => <IconCheck {...p} />;
const TrendingUp = (p: any) => <IconTrendingUp {...p} />;
const Star = (p: any) => <IconStar {...p} />;
const AlertCircle = (p: any) => <IconAlertCircle {...p} />;
const CreditCard = (p: any) => <IconWallet {...p} />;
const Clock = (p: any) => <IconClock {...p} />;

import { PageShell } from "@/components/PageShell";

type EligibilityRow = {
    batchId: string;
    batchName: string;
    rate: number;
    daysRemaining: number;
    batchEnded: boolean;
    eligible: boolean;
    pendingRequest: { id: string; status: string; requestedAmount: number } | null;
};

// Revenue History row — one of two shapes: a real transaction (already
// requested/approved/paid, from `earnings`) or a batch that hasn't been
// requested yet (from the eligibility list) so it can still show up with a
// "Pending" state + day count instead of being invisible until requested.
// This is the fix for "teacher doesn't see pending pay for their courses" —
// `earnings` alone only ever contains rows that already have a
// teacher_payments record.
type RevenueRow = {
    key: string;
    date: string | null;
    batchName: string;
    amount: number;
    amountIsRate: boolean;
    status: "PAID" | "PENDING" | "NOT_ELIGIBLE" | "BATCH_ENDED" | "READY";
    daysRemaining: number | null;
    // Only set for a row backed by a real teacher_payments row (i.e. it's
    // been requested at least once) — null for the synthetic "not yet
    // requested" rows built from the eligibility list, which have nothing to
    // show a detail modal for.
    paymentId: string | null;
};

export default function Earnings() {
    const { earnings, session, fullName, email, phone } = useTeacher();
    const router = useRouter();
    const [tab, setTab] = useState("overview");
    const [eligibility, setEligibility] = useState<EligibilityRow[]>([]);
    const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);

    useEffect(() => {
        if (!session?.access_token) return;
        apiFetch("/teacher/payments/eligibility", session.access_token)
            .then((res) => setEligibility(res.batches || []))
            .catch(() => {});
    }, [session?.access_token]);

    const totalPaid = earnings.filter((e) => e.status === "PAID").reduce((s, e) => s + e.amount, 0);
    const thisMonth = earnings
        .filter((e) => new Date(e.date).getMonth() === new Date().getMonth())
        .reduce((s, e) => s + e.amount, 0);
    const lastPayout = [...earnings]
        .filter((e) => e.status === "PAID")
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];

    // Every batch that already has a transaction (requested/approved/paid)
    // shows that transaction as-is; a batch with NO transaction yet gets a
    // synthetic row instead, so it isn't invisible until a payout is requested.
    const requestedBatchNames = new Set(earnings.map((e) => e.classTitle));
    const revenueRows: RevenueRow[] = [
        ...earnings.map((e) => ({
            key: e.id,
            date: e.date,
            batchName: e.classTitle,
            amount: e.amount,
            amountIsRate: false,
            status: e.status,
            daysRemaining: null,
            paymentId: e.id,
        })),
        ...eligibility
            .filter((b) => !requestedBatchNames.has(b.batchName))
            .map((b) => ({
                key: `elig-${b.batchId}`,
                date: null,
                batchName: b.batchName,
                amount: b.rate,
                amountIsRate: true,
                paymentId: null,
                status: b.eligible
                    ? ("READY" as const)
                    : b.batchEnded
                      ? ("BATCH_ENDED" as const)
                      : ("NOT_ELIGIBLE" as const),
                daysRemaining: b.daysRemaining,
            })),
    ].sort((a, b) => {
        // Real transactions (newest first) before not-yet-requested batches;
        // among the latter, closest-to-eligible first.
        if (a.date && b.date) return new Date(b.date).getTime() - new Date(a.date).getTime();
        if (a.date) return -1;
        if (b.date) return 1;
        return (a.daysRemaining ?? 0) - (b.daysRemaining ?? 0);
    });

    const REVENUE_STATUS_LABEL: Record<RevenueRow["status"], string> = {
        PAID: "Paid",
        PENDING: "Pending",
        READY: "Ready to withdraw",
        NOT_ELIGIBLE: "Not yet eligible",
        BATCH_ENDED: "Batch ended",
    };
    const REVENUE_STATUS_COLOR: Record<RevenueRow["status"], string> = {
        PAID: "teal",
        PENDING: "yellow",
        READY: "blue",
        NOT_ELIGIBLE: "gray",
        BATCH_ENDED: "gray",
    };

    return (
        <PageTransition>
            <PageShell title="Earnings" icon={<CreditCard size={20} />}>
                <div className="w-full h-full p-6">
                <Tabs value={tab} onChange={(v) => setTab(v || "overview")} mb="lg">
                    <Tabs.List>
                        <Tabs.Tab value="overview">Overview</Tabs.Tab>
                        <Tabs.Tab value="withdraw" leftSection={<IconWallet size={14} />}>Payments</Tabs.Tab>
                    </Tabs.List>
                    <Tabs.Panel value="overview" pt="md">
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md" mb="lg">
                        <StatCard label="This Month" value={formatCurrency(thisMonth)} hint="Paid + pending" icon={<TrendingUp size={20} />} />
                        <StatCard
                            label="Last Payout"
                            value={lastPayout ? formatCurrency(lastPayout.amount) : "-"}
                            hint={lastPayout ? `Disbursed ${formatDate(lastPayout.date)}` : "No payouts yet"}
                            icon={<Clock size={20} />}
                            delay={0.1}
                        />
                        <StatCard label="Total Lifetime Earnings" value={formatCurrency(totalPaid)} hint={`Across ${earnings.filter((e) => e.status === "PAID").length} paid batches`} icon={<CreditCard size={20} />} delay={0.2} />
                    </SimpleGrid>

                    {earnings.length === 0 ? (
                        <div className="mb-6 flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 text-sm text-slate-600 dark:text-slate-300">
                            <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-500" />
                            <div>
                                Earnings show up here only after you request a payout — a batch becomes eligible 30 days after it starts, and you'll need your payout details on file first.{" "}
                                <button
                                    type="button"
                                    onClick={() => setTab("withdraw")}
                                    className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                                >
                                    Check the Payments tab
                                </button>{" "}
                                to see when your batches become eligible.
                            </div>
                        </div>
                    ) : null}

                    <div className="bg-[var(--surface-card)] border border-[var(--border)] rounded-xl shadow-sm overflow-hidden flex flex-col">
                        <div className="p-5 border-b border-[var(--border)] bg-[var(--surface)] flex justify-between items-center">
                            <h2 className="text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
                                <CreditCard
                                    size={18}
                                    className="text-emerald-600 dark:text-emerald-400"
                                />{" "}
                                Revenue History
                            </h2>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={earnings.length === 0}
                                onClick={() => downloadEarningsCsv(earnings)}
                            >
                                Export Statement
                            </Button>
                        </div>
                        <div className="max-h-[70vh] overflow-y-auto">
                            {revenueRows.length === 0 ? (
                                <div className="py-12 text-center text-slate-500 text-sm">
                                    No batches yet.
                                </div>
                            ) : (
                                <Table.ScrollContainer minWidth={560}>
                                    <Table verticalSpacing="sm" horizontalSpacing="md">
                                        <Table.Thead>
                                            <Table.Tr>
                                                <Table.Th>Batch</Table.Th>
                                                <Table.Th>Date / eligibility</Table.Th>
                                                <Table.Th ta="right">Amount</Table.Th>
                                                <Table.Th ta="right">Status</Table.Th>
                                            </Table.Tr>
                                        </Table.Thead>
                                        <Table.Tbody>
                                            {revenueRows.map((r) => (
                                                <Table.Tr
                                                    key={r.key}
                                                    onClick={() => r.paymentId && setSelectedPaymentId(r.paymentId)}
                                                    style={r.paymentId ? { cursor: "pointer" } : undefined}
                                                >
                                                    <Table.Td>
                                                        <MText size="sm" fw={600} lineClamp={1}>
                                                            {r.batchName}
                                                        </MText>
                                                    </Table.Td>
                                                    <Table.Td>
                                                        <MText size="xs" c="dimmed">
                                                            {r.date
                                                                ? formatDate(r.date)
                                                                : r.status === "BATCH_ENDED"
                                                                  ? "Batch ended, not requested"
                                                                  : r.status === "READY"
                                                                    ? "Eligible now"
                                                                    : `${r.daysRemaining} day${r.daysRemaining === 1 ? "" : "s"} until eligible`}
                                                        </MText>
                                                    </Table.Td>
                                                    <Table.Td ta="right">
                                                        <MText size="sm" fw={700} c={r.amountIsRate ? "dimmed" : undefined}>
                                                            {formatCurrency(r.amount)}
                                                            {r.amountIsRate ? "/mo" : ""}
                                                        </MText>
                                                    </Table.Td>
                                                    <Table.Td ta="right">
                                                        <Badge
                                                            size="sm"
                                                            variant="light"
                                                            color={REVENUE_STATUS_COLOR[r.status]}
                                                        >
                                                            {REVENUE_STATUS_LABEL[r.status]}
                                                        </Badge>
                                                    </Table.Td>
                                                </Table.Tr>
                                            ))}
                                        </Table.Tbody>
                                    </Table>
                                </Table.ScrollContainer>
                            )}
                        </div>
                    </div>
                    </Tabs.Panel>
                    <Tabs.Panel value="withdraw" pt="md">
                        {session?.access_token ? (
                            <WithdrawTab
                                token={session.access_token}
                                defaultName={fullName}
                                defaultEmail={email}
                                defaultPhone={phone}
                            />
                        ) : null}
                    </Tabs.Panel>
                </Tabs>
                </div>
                {selectedPaymentId && session?.access_token ? (
                    <PaymentDetailModal
                        token={session.access_token}
                        paymentId={selectedPaymentId}
                        onClose={() => setSelectedPaymentId(null)}
                    />
                ) : null}
            </PageShell>
        </PageTransition>
    );
}
