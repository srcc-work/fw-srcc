"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Wallet2 as IconFees, CreditCard, CheckCircle1 as CheckCircle, InfoCircle } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { Chip, PAYMENT_STATUS_TONE, FEE_INSTALLMENT_STATUS_TONE, FEE_PLAN_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PaymentSuccessModal } from "@/components/PaymentSuccessModal";
import { PaymentDetailModal } from "./components/PaymentDetailModal";
import { loadRazorpayCheckout } from "@/lib/razorpay";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface FeeInstallment {
    id: string;
    installmentNumber: number;
    amount: number;
    dueDate: string;
    status: "PENDING" | "DUE" | "PAID" | "OVERDUE" | "BLOCKED";
    paidAt: string | null;
}

interface FeePlan {
    id: string;
    totalAmount: number;
    planType: "FULL" | "EMI" | null;
    installmentCount: number;
    status: "ACTIVE" | "COMPLETED" | "CANCELLED";
    batch: { name: string; subject: string; grade: string };
    installments: FeeInstallment[];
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
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/fee-plans", token] : null, swrFetcher);
    const { data: regFeeData } = useSWR(token ? ["/student/registration-fee", token] : null, swrFetcher);
    const feePlans: FeePlan[] = data?.feePlans || [];
    // Only the public self-serve signup path ever has one (see CLAUDE.md's
    // "Admin-direct path" - a walk-in student has no studentRegistrations row
    // at all, not an error). Distinct one-time fee from the per-cohort fee
    // plans above - shown as its own history row, never merged into
    // dueAmount below since it's already settled pre-account.
    const registrationFee: RegistrationFee | null = regFeeData?.registrationFee || null;
    const [choosingId, setChoosingId] = useState<string | null>(null);
    const [payingInstallmentId, setPayingInstallmentId] = useState<string | null>(null);
    const [payingOffPlanId, setPayingOffPlanId] = useState<string | null>(null);
    const [successOpen, setSuccessOpen] = useState(false);
    const [detailModal, setDetailModal] = useState<{
        url: string;
        local: { label: string; subtitle?: string; amount: number; status: string; createdAt: string | null; paidAt: string | null };
    } | null>(null);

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

    const { dueAmount, dueCount, paidCount } = useMemo(() => {
        let dueAmount = 0, dueCount = 0, paidCount = 0;
        for (const plan of feePlans) {
            for (const i of plan.installments) {
                if (i.status === "PAID") paidCount++;
                else { dueAmount += i.amount; dueCount++; }
            }
        }
        return { dueAmount, dueCount, paidCount };
    }, [feePlans]);

    const handleChoosePlan = async (planId: string, planType: "FULL" | "EMI") => {
        setChoosingId(planId);
        try {
            const res = await apiFetch(`/student/fee-plans/${planId}/choose`, token, {
                method: "POST",
                body: JSON.stringify({ planType }),
            });
            if (!res.success) throw new Error(res.error || "Failed to set up plan");
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Couldn't set up plan", message: err.message, color: "red" });
        } finally {
            setChoosingId(null);
        }
    };

    const runCheckout = async (orderData: any, name: string, verify: (response: any) => Promise<void>) => {
        await loadRazorpayCheckout();
        await new Promise<void>((resolve, reject) => {
            const rz = new window.Razorpay({
                key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
                amount: orderData.amount,
                currency: orderData.currency,
                order_id: orderData.id,
                name,
                handler: async (response: any) => {
                    try {
                        await verify(response);
                        resolve();
                    } catch (err) {
                        reject(err);
                    }
                },
                modal: { ondismiss: () => reject(new Error("Payment cancelled.")) },
            });
            rz.open();
        });
    };

    const handlePayInstallment = async (installmentId: string, batchName: string) => {
        setPayingInstallmentId(installmentId);
        try {
            const orderRes = await apiFetch(`/student/fee-installments/${installmentId}/order`, token, { method: "POST" });
            if (!orderRes.success) throw new Error(orderRes.error || "Failed to start payment.");
            await runCheckout(orderRes.order, batchName, async (response) => {
                const verifyRes = await apiFetch(`/student/fee-installments/${installmentId}/verify`, token, {
                    method: "POST",
                    body: JSON.stringify(response),
                });
                if (!verifyRes.success) throw new Error(verifyRes.error || "Payment verification failed.");
            });
            setSuccessOpen(true);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Payment failed", message: err.message, color: "red" });
        } finally {
            setPayingInstallmentId(null);
        }
    };

    const handlePayoff = async (planId: string, batchName: string) => {
        setPayingOffPlanId(planId);
        try {
            const orderRes = await apiFetch(`/student/fee-plans/${planId}/payoff/order`, token, { method: "POST" });
            if (!orderRes.success) throw new Error(orderRes.error || "Failed to start payment.");
            await runCheckout(orderRes.order, `${batchName} - Remaining balance`, async (response) => {
                const verifyRes = await apiFetch(`/student/fee-plans/${planId}/payoff/verify`, token, {
                    method: "POST",
                    body: JSON.stringify(response),
                });
                if (!verifyRes.success) throw new Error(verifyRes.error || "Payment verification failed.");
            });
            setSuccessOpen(true);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Payment failed", message: err.message, color: "red" });
        } finally {
            setPayingOffPlanId(null);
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
                ) : feePlans.length === 0 && !registrationFee ? (
                    <EmptyState icon={<IconFees size={26} />} title="No fees on record" description="Fee records appear here once you're enrolled in a batch." />
                ) : (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <StatCard label="Amount Due" value={`₹${dueAmount.toLocaleString("en-IN")}`} icon={<IconFees size={20} />} />
                            <StatCard label="Installments Due" value={dueCount} icon={<CreditCard size={20} />} />
                            <StatCard label="Paid to Date" value={paidCount} icon={<CheckCircle size={20} />} />
                        </div>

                        <div className="flex flex-col gap-4">
                            {feePlans.map((plan) => {
                                const unpaid = plan.installments.filter((i) => i.status !== "PAID");
                                return (
                                    <div key={plan.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                                        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                                            <div>
                                                <p className="font-bold text-sm text-slate-900 dark:text-white">{plan.batch.name}</p>
                                                <p className="text-xs text-slate-500 mt-0.5">{plan.batch.subject} · {plan.batch.grade}</p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-lg font-bold text-slate-900 dark:text-white">₹{plan.totalAmount.toLocaleString("en-IN")}</span>
                                                <Chip tone={FEE_PLAN_STATUS_TONE[plan.status] ?? "neutral"}>{plan.status}</Chip>
                                            </div>
                                        </div>

                                        {plan.planType === null && plan.status === "ACTIVE" ? (
                                            <div className="flex flex-col sm:flex-row gap-3">
                                                <Button
                                                    className="flex-1"
                                                    loading={choosingId === plan.id}
                                                    onClick={() => handleChoosePlan(plan.id, "FULL")}
                                                    leftSection={<CreditCard size={13} />}
                                                >
                                                    Pay in full - ₹{plan.totalAmount.toLocaleString("en-IN")}
                                                </Button>
                                                <Button
                                                    className="flex-1"
                                                    variant="outline"
                                                    loading={choosingId === plan.id}
                                                    onClick={() => handleChoosePlan(plan.id, "EMI")}
                                                >
                                                    Set up EMI ({plan.installmentCount} months)
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col gap-2.5">
                                                {plan.installments
                                                    .slice()
                                                    .sort((a, b) => a.installmentNumber - b.installmentNumber)
                                                    .map((i) => (
                                                        <div key={i.id} className="flex items-center justify-between gap-3 flex-wrap rounded-xl border border-slate-100 dark:border-slate-800 px-3.5 py-2.5">
                                                            <div className="flex items-center gap-2">
                                                                <span className="text-xs font-semibold text-slate-500">#{i.installmentNumber}</span>
                                                                <span className="text-sm font-semibold text-slate-900 dark:text-white">₹{i.amount.toLocaleString("en-IN")}</span>
                                                                <span className="text-xs text-slate-400">
                                                                    {i.status === "PAID" && i.paidAt
                                                                        ? `Paid ${new Date(i.paidAt).toLocaleDateString([], { day: "2-digit", month: "short" })}`
                                                                        : `Due ${new Date(i.dueDate).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })}`}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-2">
                                                                <Chip tone={FEE_INSTALLMENT_STATUS_TONE[i.status] ?? "neutral"}>{i.status}</Chip>
                                                                {i.status !== "PAID" && (
                                                                    <Button
                                                                        size="xs"
                                                                        loading={payingInstallmentId === i.id}
                                                                        onClick={() => handlePayInstallment(i.id, plan.batch.name)}
                                                                        leftSection={<CreditCard size={12} />}
                                                                    >
                                                                        Pay Now
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}

                                                {plan.planType === "EMI" && plan.status === "ACTIVE" && unpaid.length >= 2 && (
                                                    <div className="flex items-center justify-between gap-3 flex-wrap pt-2 mt-1 border-t border-slate-100 dark:border-slate-800">
                                                        <p className="text-xs text-slate-500">
                                                            Pay the remaining ₹{unpaid.reduce((s, i) => s + i.amount, 0).toLocaleString("en-IN")} in one go.
                                                        </p>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            loading={payingOffPlanId === plan.id}
                                                            onClick={() => handlePayoff(plan.id, plan.batch.name)}
                                                        >
                                                            Pay remaining balance
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {registrationFee && (
                            <div>
                                <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Registration fee</p>
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                                    <table className="w-full text-sm">
                                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                                            <tr>
                                                <th className="text-left px-4 py-2.5 font-semibold">Item</th>
                                                <th className="text-left px-4 py-2.5 font-semibold">Amount</th>
                                                <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                                                <th className="text-left px-4 py-2.5 font-semibold">Paid On</th>
                                                <th className="text-right px-4 py-2.5 font-semibold">Details</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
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
