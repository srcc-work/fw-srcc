"use client";
import { CreditCard } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip, FEE_INSTALLMENT_STATUS_TONE, FEE_PLAN_STATUS_TONE } from "@/components/ui/Chip";
import type { FeePlan } from "./feeTypes";

interface PlanLedgerProps {
    plan: FeePlan;
    choosing: boolean;
    payingInstallmentId: string | null;
    payingOff: boolean;
    onChoose: (planType: "FULL" | "EMI") => void;
    onPayInstallment: (installmentId: string) => void;
    onPayoff: () => void;
}

const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });

/** Master/detail split: plan identity in a fixed left column, the payment
 * schedule as a ruled table on the right. */
export function PlanLedger({ plan, choosing, payingInstallmentId, payingOff, onChoose, onPayInstallment, onPayoff }: PlanLedgerProps) {
    const cancelled = plan.status === "CANCELLED";
    const unpaid = plan.installments.filter((i) => i.status !== "PAID");
    const unpaidTotal = unpaid.reduce((s, i) => s + i.amount, 0);
    const paidTotal = plan.installments.filter((i) => i.status === "PAID").reduce((s, i) => s + i.amount, 0);
    const paidPct = plan.totalAmount ? Math.round((paidTotal / plan.totalAmount) * 100) : 0;

    return (
        <article className="grid md:grid-cols-[16rem_1fr] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-col gap-3 p-5 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800">
                <div>
                    <p className="font-semibold text-[#11224E] dark:text-white">{plan.batch.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                        {[plan.batch.subject, plan.batch.grade].filter(Boolean).join(" · ")}
                    </p>
                </div>
                <p className="text-2xl font-bold tabular-nums text-[#11224E] dark:text-white">
                    ₹{plan.totalAmount.toLocaleString("en-IN")}
                </p>
                <div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-[#F87B1B]" style={{ width: `${paidPct}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">{paidPct}% paid</p>
                </div>
                <div className="flex items-center gap-2">
                    <Chip tone={FEE_PLAN_STATUS_TONE[plan.status] ?? "neutral"}>{plan.status}</Chip>
                    {plan.planType && (
                        <span className="text-xs text-slate-500">{plan.planType === "EMI" ? "EMI" : "Full payment"}</span>
                    )}
                </div>
            </div>

            <div className="min-w-0">
                {plan.planType === null && plan.status === "ACTIVE" ? (
                    <div className="flex h-full flex-col justify-center gap-3 p-5">
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                            Choose how to pay for this batch.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Button className="flex-1" loading={choosing} onClick={() => onChoose("FULL")} leftSection={<CreditCard size={13} />}>
                                Pay in full - ₹{plan.totalAmount.toLocaleString("en-IN")}
                            </Button>
                            <Button className="flex-1" variant="outline" loading={choosing} onClick={() => onChoose("EMI")}>
                                Set up EMI ({plan.installmentCount} months)
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                                        <th className="px-5 py-2.5 font-semibold w-12">#</th>
                                        <th className="px-3 py-2.5 font-semibold">Due</th>
                                        <th className="px-3 py-2.5 font-semibold">Amount</th>
                                        <th className="px-3 py-2.5 font-semibold">Status</th>
                                        <th className="px-5 py-2.5 font-semibold text-right">
                                            <span className="sr-only">Action</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {plan.installments
                                        .slice()
                                        .sort((a, b) => a.installmentNumber - b.installmentNumber)
                                        .map((i) => {
                                            const st = i.status !== "PAID" && cancelled ? "CANCELLED" : i.status;
                                            return (
                                                <tr key={i.id}>
                                                    <td className="px-5 py-3 text-slate-500 tabular-nums">{i.installmentNumber}</td>
                                                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                                                        {i.status === "PAID" && i.paidAt ? `Paid ${fmtDate(i.paidAt)}` : fmtDate(i.dueDate)}
                                                    </td>
                                                    <td className="px-3 py-3 font-semibold tabular-nums text-[#11224E] dark:text-white">
                                                        ₹{i.amount.toLocaleString("en-IN")}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <Chip tone={FEE_INSTALLMENT_STATUS_TONE[st] ?? "neutral"}>{st}</Chip>
                                                    </td>
                                                    <td className="px-5 py-3 text-right">
                                                        {i.status !== "PAID" && !cancelled && (
                                                            <Button
                                                                size="xs"
                                                                loading={payingInstallmentId === i.id}
                                                                onClick={() => onPayInstallment(i.id)}
                                                                leftSection={<CreditCard size={12} />}
                                                            >
                                                                Pay now
                                                            </Button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                </tbody>
                            </table>
                        </div>
                        {plan.planType === "EMI" && plan.status === "ACTIVE" && unpaid.length >= 2 && (
                            <div className="flex items-center justify-between gap-3 flex-wrap border-t border-slate-200 dark:border-slate-800 px-5 py-3">
                                <p className="text-xs text-slate-500">
                                    Clear the remaining ₹{unpaidTotal.toLocaleString("en-IN")} in one payment.
                                </p>
                                <Button size="sm" variant="outline" loading={payingOff} onClick={onPayoff}>
                                    Pay remaining balance
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </article>
    );
}
