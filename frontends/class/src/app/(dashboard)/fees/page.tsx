"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Wallet2 as IconFees, CreditCard, CheckCircle1 as CheckCircle, InfoCircle } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { Chip, PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PaymentSuccessModal } from "@/components/PaymentSuccessModal";
import { PaymentDetailModal } from "./components/PaymentDetailModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Payment {
    id: string;
    batchId: string;
    amount: number;
    status: "pending" | "paid" | "failed" | "refunded";
    createdAt: string;
    paidAt: string | null;
    batch: { name: string; subject: string; grade: string };
}

interface RegistrationFee {
    registrationFeeAmount: number;
    regFeePaidAt: string | null;
    razorpayPaymentId: string | null;
    createdAt: string;
}

export default function FeesPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const notifications = useNotifications();
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/payments", token] : null, swrFetcher);
    const { data: regFeeData } = useSWR(token ? ["/student/registration-fee", token] : null, swrFetcher);
    const payments: Payment[] = data?.payments || [];
    // Only the public self-serve signup path ever has one (see CLAUDE.md's
    // "Admin-direct path" - a walk-in student has no studentRegistrations row
    // at all, not an error). Distinct one-time fee from the per-cohort
    // payments above - shown as its own history row, never merged into
    // dueAmount/paidAmount below since it's already settled pre-account.
    const registrationFee: RegistrationFee | null = regFeeData?.registrationFee || null;
    const [payingId, setPayingId] = useState<string | null>(null);
    const [successOpen, setSuccessOpen] = useState(false);
    const [detailModal, setDetailModal] = useState<{
        url: string;
        local: { label: string; subtitle?: string; amount: number; status: string; createdAt: string | null; paidAt: string | null };
    } | null>(null);

    const openPaymentDetails = (p: Payment) => {
        setDetailModal({
            url: `/student/payments/${p.id}/razorpay-details`,
            local: { label: p.batch.name, subtitle: `${p.batch.subject} · ${p.batch.grade}`, amount: p.amount, status: p.status, createdAt: p.createdAt, paidAt: p.paidAt },
        });
    };

    const openRegistrationFeeDetails = () => {
        if (!registrationFee) return;
        setDetailModal({
            url: `/student/registration-fee/details`,
            local: {
                label: "Registration Fee",
                amount: registrationFee.registrationFeeAmount,
                status: registrationFee.regFeePaidAt ? "paid" : "pending",
                createdAt: registrationFee.createdAt,
                paidAt: registrationFee.regFeePaidAt,
            },
        });
    };

    const { due, paid, dueAmount, paidAmount, lastPaid } = useMemo(() => {
        const dueRows = payments.filter((p) => p.status === "pending" || p.status === "failed");
        const paidRows = payments.filter((p) => p.status === "paid");
        const sortedPaid = [...paidRows].sort((a, b) => new Date(b.paidAt || 0).getTime() - new Date(a.paidAt || 0).getTime());
        return {
            due: dueRows,
            paid: paidRows,
            dueAmount: dueRows.reduce((s, p) => s + p.amount, 0),
            paidAmount: paidRows.reduce((s, p) => s + p.amount, 0),
            lastPaid: sortedPaid[0] || null,
        };
    }, [payments]);

    const handlePay = async (paymentId: string) => {
        setPayingId(paymentId);
        try {
            const res = await apiFetch(`/student/payments/${paymentId}/pay`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error || "Payment failed");
            setSuccessOpen(true);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Payment failed", message: err.message, color: "red" });
        } finally {
            setPayingId(null);
        }
    };

    return (
        <PageShell>
            <div className="p-6 w-full flex flex-col gap-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8">
                        <span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                    </div>
                ) : payments.length === 0 && !registrationFee ? (
                    <EmptyState icon={<IconFees size={26} />} title="No fees on record" description="Fee records appear here once you're enrolled in a batch." />
                ) : (
    <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <StatCard label="Amount Due" value={`₹${dueAmount.toLocaleString("en-IN")}`} icon={<IconFees size={20} />} />
                            <StatCard label="Installments Due" value={due.length} icon={<CreditCard size={20} />} />
                            <StatCard label="Paid to Date" value={paid.length} icon={<CheckCircle size={20} />} />
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            <div className="lg:col-span-8 flex flex-col gap-6">
                                {due.length > 0 && (
                                    <div>
                                        <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Payment due</p>
                                        <div className="flex flex-col gap-2.5">
                                            {due.map((p) => (
                                                <div key={p.id} className="rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                                                    <div>
                                                        <p className="font-bold text-sm text-slate-900 dark:text-white">{p.batch.name}</p>
                                                        <p className="text-xs text-slate-500 mt-0.5">{p.batch.subject} · {p.batch.grade}</p>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-lg font-bold text-slate-900 dark:text-white">₹{p.amount.toLocaleString("en-IN")}</span>
                                                        <Chip tone={PAYMENT_STATUS_TONE[p.status]}>{p.status}</Chip>
                                                        <button
                                                            type="button"
                                                            onClick={() => openPaymentDetails(p)}
                                                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#11224E] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                            aria-label="View payment details"
                                                        >
                                                            <InfoCircle size={16} />
                                                        </button>
                                                        <Button size="sm" loading={payingId === p.id} onClick={() => handlePay(p.id)} leftSection={<CreditCard size={13} />}>
                                                            Pay Now
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Payment history</p>
                                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                                        <table className="w-full text-sm">
                                            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                                                <tr>
                                                    <th className="text-left px-4 py-2.5 font-semibold">Batch</th>
                                                    <th className="text-left px-4 py-2.5 font-semibold">Amount</th>
                                                    <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                                                    <th className="text-left px-4 py-2.5 font-semibold">Paid On</th>
                                                    <th className="text-right px-4 py-2.5 font-semibold">Details</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                {registrationFee && (
                                                    <tr>
                                                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">Registration Fee</td>
                                                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">₹{registrationFee.registrationFeeAmount.toLocaleString("en-IN")}</td>
                                                        <td className="px-4 py-2.5"><Chip tone={PAYMENT_STATUS_TONE[registrationFee.regFeePaidAt ? "paid" : "pending"]}>{registrationFee.regFeePaidAt ? "paid" : "pending"}</Chip></td>
                                                        <td className="px-4 py-2.5 text-slate-500">{registrationFee.regFeePaidAt ? new Date(registrationFee.regFeePaidAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                                                        <td className="px-4 py-2.5 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={openRegistrationFeeDetails}
                                                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#11224E] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                                aria-label="View registration fee details"
                                                            >
                                                                <InfoCircle size={16} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                )}
                                                {payments.map((p) => (
                                                    <tr key={p.id}>
                                                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">{p.batch.name}</td>
                                                        <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">₹{p.amount.toLocaleString("en-IN")}</td>
                                                        <td className="px-4 py-2.5"><Chip tone={PAYMENT_STATUS_TONE[p.status]}>{p.status}</Chip></td>
                                                        <td className="px-4 py-2.5 text-slate-500">{p.paidAt ? new Date(p.paidAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : "—"}</td>
                                                        <td className="px-4 py-2.5 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => openPaymentDetails(p)}
                                                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#11224E] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                                aria-label="View payment details"
                                                            >
                                                                <InfoCircle size={16} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">Ledger summary</p>
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-slate-500">Total paid</span>
                                    <span className="font-bold text-slate-900 dark:text-white">₹{paidAmount.toLocaleString("en-IN")}</span>
                                </div>
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-slate-500">Total due</span>
                                    <span className="font-bold text-slate-900 dark:text-white">₹{dueAmount.toLocaleString("en-IN")}</span>
                                </div>
                                {lastPaid && (
                                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                                        <p className="text-xs text-slate-500 mb-1">Most recent payment</p>
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{lastPaid.batch.name}</p>
                                        <p className="text-xs text-slate-500">₹{lastPaid.amount.toLocaleString("en-IN")} on {lastPaid.paidAt ? new Date(lastPaid.paidAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : "—"}</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>
            <PaymentSuccessModal opened={successOpen} onClose={() => setSuccessOpen(false)} message="Your fee payment was received." />
            {detailModal && (
                <PaymentDetailModal
                    opened={!!detailModal}
                    onClose={() => setDetailModal(null)}
                    token={token}
                    detailsUrl={detailModal.url}
                    local={detailModal.local}
                />
            )}
        </PageShell>
    );
}
