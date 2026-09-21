"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Book4, CalendarTime, Hat1, DashboardSquare1, Search1, ClockThree, UserMultiple1, CertificateBadge1, User2, ChevronLeft, ChevronRight, Check, ErrorCircle1, Video, ChevronDown, Bell1, UserMultiple4, FileTextMultiple, Wallet2, Gear1, Phone, MapMarker5, Envelope1, TrendUp2, StarFat, Shield1Check, Globe2, Exit } from "@tailgrids/icons";
import { motion, AnimatePresence } from "motion/react";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/FormFields";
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

const BookOpen = (p: any) => <Book4 {...p} />;
const GraduationCap = (p: any) => <Hat1 {...p} />;
const LayoutDashboard = (p: any) => <DashboardSquare1 {...p} />;
const LogOut = (p: any) => <Exit {...p} />;
const Search = (p: any) => <Search1 {...p} />;
const Settings = (p: any) => <Gear1 {...p} />;
const Users = (p: any) => <UserMultiple4 {...p} />;
const FileText = (p: any) => <FileTextMultiple {...p} />;
const Trophy = (p: any) => <CertificateBadge1 {...p} />;
const User = (p: any) => <User2 {...p} />;
const MapPin = (p: any) => <MapMarker5 {...p} />;
const Mail = (p: any) => <Envelope1 {...p} />;
const TrendingUp = (p: any) => <TrendUp2 {...p} />;
const Star = (p: any) => <StarFat {...p} />;
const AlertCircle = (p: any) => <ErrorCircle1 {...p} />;
const CreditCard = (p: any) => <Wallet2 {...p} />;
const Clock = (p: any) => <ClockThree {...p} />;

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

// Revenue History row - one of two shapes: a real transaction (already
// requested/approved/paid, from `earnings`) or a batch that hasn't been
// requested yet (from the eligibility list) so it can still show up with a
// "Pending" state + day count instead of being invisible until requested.
// This is the fix for "teacher doesn't see pending pay for their courses" -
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
    // been requested at least once) - null for the synthetic "not yet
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
    const STATUS_HEX: Record<string, string> = {
        teal: "#0D9488",
        yellow: "#CA8A04",
        blue: "#2563EB",
        gray: "#64748B",
    };
    function StatusBadge({ status }: { status: RevenueRow["status"] }) {
        const hex = STATUS_HEX[REVENUE_STATUS_COLOR[status]];
        return (
            <span
                className="text-xs font-medium rounded-full px-2.5 py-1 inline-block text-white"
                style={{ backgroundColor: hex }}
            >
                {REVENUE_STATUS_LABEL[status]}
            </span>
        );
    }

    return (
        <PageTransition>
            <PageShell title="Earnings" icon={<CreditCard size={20} />}>
                <div className="w-full h-full p-6">
                <Tabs
                    value={tab}
                    onChange={(v) => setTab(v || "overview")}
                    className="mb-6"
                    items={[
                        { value: "overview", label: "Overview" },
                        { value: "withdraw", label: "Payments", icon: <Wallet2 size={14} /> },
                    ]}
                />
                {tab === "overview" ? (
                    <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                        <StatCard label="This Month" value={formatCurrency(thisMonth)} hint="Paid + pending" icon={<TrendingUp size={20} />} />
                        <StatCard
                            label="Last Payout"
                            value={lastPayout ? formatCurrency(lastPayout.amount) : "-"}
                            hint={lastPayout ? `Disbursed ${formatDate(lastPayout.date)}` : "No payouts yet"}
                            icon={<Clock size={20} />}
                            delay={0.1}
                        />
                        <StatCard label="Total Lifetime Earnings" value={formatCurrency(totalPaid)} hint={`Across ${earnings.filter((e) => e.status === "PAID").length} paid batches`} icon={<CreditCard size={20} />} delay={0.2} />
                    </div>

                    {earnings.length === 0 ? (
                        <div className="mb-6 flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4 text-sm text-slate-600 dark:text-slate-300">
                            <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-500" />
                            <div>
                                Earnings show up here only after you request a payout - a batch becomes eligible 30 days after it starts, and you'll need your payout details on file first.{" "}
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
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[560px] text-sm">
                                        <thead>
                                            <tr>
                                                <th className="text-left px-5 py-2.5 text-xs font-medium text-[var(--text-muted)]">Batch</th>
                                                <th className="text-left px-5 py-2.5 text-xs font-medium text-[var(--text-muted)]">Date / eligibility</th>
                                                <th className="text-right px-5 py-2.5 text-xs font-medium text-[var(--text-muted)]">Amount</th>
                                                <th className="text-right px-5 py-2.5 text-xs font-medium text-[var(--text-muted)]">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {revenueRows.map((r) => (
                                                <tr
                                                    key={r.key}
                                                    onClick={() => r.paymentId && setSelectedPaymentId(r.paymentId)}
                                                    style={r.paymentId ? { cursor: "pointer" } : undefined}
                                                    className="border-t border-[var(--border)] hover:bg-[var(--surface)]"
                                                >
                                                    <td className="px-5 py-2.5">
                                                        <span className="text-sm font-semibold truncate block max-w-[220px]">
                                                            {r.batchName}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-2.5">
                                                        <span className="text-xs text-[var(--text-muted)]">
                                                            {r.date
                                                                ? formatDate(r.date)
                                                                : r.status === "BATCH_ENDED"
                                                                  ? "Batch ended, not requested"
                                                                  : r.status === "READY"
                                                                    ? "Eligible now"
                                                                    : `${r.daysRemaining} day${r.daysRemaining === 1 ? "" : "s"} until eligible`}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-2.5 text-right">
                                                        <span
                                                            className="text-sm font-bold"
                                                            style={r.amountIsRate ? { color: "var(--text-muted)" } : undefined}
                                                        >
                                                            {formatCurrency(r.amount)}
                                                            {r.amountIsRate ? "/mo" : ""}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-2.5 text-right">
                                                        <StatusBadge status={r.status} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                    </>
                ) : (
                    session?.access_token ? (
                        <WithdrawTab
                            token={session.access_token}
                            defaultName={fullName}
                            defaultEmail={email}
                            defaultPhone={phone}
                        />
                    ) : null
                )}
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
