"use client";
import { Chip } from "@/components/ui/Chip";
import { formatCurrency } from "@/modules/teacher/components";
import { PAY_TYPE_LABEL, type CurrentPayroll } from "./types";

// Running estimate for the in-progress month: earnings only, before any
// bonus/deduction lines the admin adds when generating the payroll run.
// Rendered as a solid navy panel so the live figure anchors the side rail.
export default function CurrentMonthCard({ data, isLoading }: { data?: CurrentPayroll; isLoading: boolean }) {
    return (
        <section className="rounded-2xl bg-[#11224E] text-white p-5">
            <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-white/60">{data ? (data.payType === "SESSION" ? data.periodLabel : `${data.periodLabel} so far`) : "This month so far"}</p>
                {data && <Chip tone="neutral" dot={false}>{PAY_TYPE_LABEL[data.payType]}</Chip>}
            </div>
            {isLoading ? (
                <p className="mt-4 text-sm text-white/70">Loading...</p>
            ) : !data ? (
                <p className="mt-4 text-sm text-white/80">Could not load this month&apos;s estimate.</p>
            ) : (
                <>
                    <p className="mt-3 text-3xl font-bold tabular-nums">{formatCurrency(data.earningsAmount)}</p>
                    <p className="mt-1 text-xs text-white/60">Estimate. Bonuses and deductions are added when the payslip is issued.</p>
                    <ul className="mt-4 space-y-2 border-t border-white/15 pt-4 text-sm">
                        {data.payType === "SALARIED" || data.payType === "SESSION" ? (
                            <li className="flex justify-between gap-3"><span className="text-white/70">{data.payType === "SESSION" ? "Fixed amount for the session" : "Fixed monthly salary"}</span><span className="font-semibold tabular-nums">{formatCurrency(data.baseSalary)}</span></li>
                        ) : data.classBreakdown.length === 0 ? (
                            <li className="text-white/70">No completed classes yet this month.</li>
                        ) : (
                            data.classBreakdown.map((b) => (
                                <li key={b.batchId ?? b.batchName} className="flex items-baseline justify-between gap-3">
                                    <span className="min-w-0">
                                        <span className="block truncate font-medium">{b.batchName}</span>
                                        <span className="block text-xs text-white/60">{data.payType === "PERCENTAGE" ? `${b.rate}% of fees received` : `${b.classes} class${b.classes === 1 ? "" : "es"} × ${formatCurrency(b.rate)}`}</span>
                                    </span>
                                    <span className="font-semibold tabular-nums shrink-0">{formatCurrency(b.amount)}</span>
                                </li>
                            ))
                        )}
                    </ul>
                </>
            )}
        </section>
    );
}
