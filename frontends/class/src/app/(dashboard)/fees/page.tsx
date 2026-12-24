"use client";

import { useMemo, useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import { Wallet2 as IconFees, InfoCircle } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Chip, PAYMENT_STATUS_TONE, FEE_INSTALLMENT_STATUS_TONE, FEE_PLAN_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PaymentSuccessModal } from "@/components/PaymentSuccessModal";
import { PaymentDetailModal } from "./components/PaymentDetailModal";
import { FeeSummary } from "./components/FeeSummary";
import { PlanLedger } from "./components/PlanLedger";
import { FeeRecords } from "./components/FeeRecords";
import type { FeePlan } from "./components/feeTypes";
import { loadRazorpayCheckout } from "@/lib/razorpay";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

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

    const { dueAmount, dueCount, paidCount, nextDueDate } = useMemo(() => {
        let dueAmount = 0, dueCount = 0, paidCount = 0;
        let nextDueDate: string | null = null;
        for (const plan of feePlans) {
            for (const i of plan.installments) {
                if (i.status === "PAID") paidCount++;
                else if (plan.status === "CANCELLED") continue;
                else {
                    dueAmount += i.amount;
                    dueCount++;
                    if (!nextDueDate || i.dueDate < nextDueDate) nextDueDate = i.dueDate;
                }
            }
        }
        return { dueAmount, dueCount, paidCount, nextDueDate };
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
            globalMutate(["/student/fee-records", token]);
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
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 p-4 sm:p-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8">
                        <span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                    </div>
                ) : feePlans.length === 0 && !registrationFee ? (
                    <EmptyState icon={<IconFees size={26} />} title="No fees on record" description="Fee records appear here once you're enrolled in a batch." />
                ) : (
                    <>
                        <FeeSummary dueAmount={dueAmount} dueCount={dueCount} paidCount={paidCount} nextDueDate={nextDueDate} />

                        <div className="flex flex-col gap-5">
                            {feePlans.map((plan) => (
                                <PlanLedger
                                    key={plan.id}
                                    plan={plan}
                                    choosing={choosingId === plan.id}
                                    payingInstallmentId={payingInstallmentId}
                                    payingOff={payingOffPlanId === plan.id}
                                    onChoose={(t) => handleChoosePlan(plan.id, t)}
                                    onPayInstallment={(id) => handlePayInstallment(id, plan.batch.name)}
                                    onPayoff={() => handlePayoff(plan.id, plan.batch.name)}
                                />
                            ))}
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
                <FeeRecords token={token} />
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
