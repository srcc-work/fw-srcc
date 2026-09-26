"use client";
import { useEffect } from "react";
import { Chip, PAYSLIP_STATUS_TONE } from "@/components/ui/Chip";
import { formatCurrency, formatDate } from "@/modules/teacher/components";
import { PAY_TYPE_LABEL, type PayslipSummary } from "./types";

/** Payslip ledger: rows grouped under year headings, amount right-aligned as
 * the primary column. Whole row opens the detail sheet. */
export default function PayslipsList({
    payslips, isLoading, highlightId, onOpen,
}: {
    payslips: PayslipSummary[];
    isLoading: boolean;
    highlightId?: string;
    onOpen: (id: string) => void;
}) {
    // Deep link from a PAYSLIP_* notification opens that payslip directly.
    useEffect(() => {
        if (highlightId && payslips.some((p) => p.id === highlightId)) onOpen(highlightId);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, payslips.length]);

    const byYear = payslips.reduce<Record<string, PayslipSummary[]>>((acc, p) => {
        const y = (p.period || "").slice(0, 4) || "Other";
        (acc[y] ||= []).push(p);
        return acc;
    }, {});
    const years = Object.keys(byYear).sort((a, b) => b.localeCompare(a));

    return (
        <section aria-labelledby="payslips-heading">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3 mb-2">
                <h2 id="payslips-heading" className="text-lg font-bold text-[#11224E] dark:text-white">Payslips</h2>
                <p className="mt-0.5 text-xs text-slate-500">Issued monthly by the admin. Open one for the full breakdown.</p>
            </div>
            {isLoading ? (
                <p className="py-8 text-sm text-slate-500">Loading payslips...</p>
            ) : payslips.length === 0 ? (
                <p className="py-10 text-sm text-slate-500">No payslips yet. Your first one appears after the admin finalizes a month&apos;s payroll.</p>
            ) : (
                years.map((y) => (
                    <div key={y} className="mt-5">
                        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">{y}</p>
                        <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                            {byYear[y].map((p) => (
                                <li key={p.id}>
                                    <button
                                        type="button"
                                        onClick={() => onOpen(p.id)}
                                        className="w-full flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 -mx-3 px-3 rounded-lg transition-colors"
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-semibold text-slate-900 dark:text-white">{p.periodLabel}</span>
                                            <span className="block text-xs text-slate-500">
                                                {PAY_TYPE_LABEL[p.payType]} · {p.classesCompleted} class{p.classesCompleted === 1 ? "" : "es"}
                                                {p.paidAt ? ` · paid ${formatDate(p.paidAt)}` : ""}
                                            </span>
                                        </span>
                                        <span className="order-3 sm:order-none basis-full sm:basis-auto"><Chip tone={PAYSLIP_STATUS_TONE[p.status] ?? "neutral"}>{p.status === "FINALIZED" ? "AWAITING PAYMENT" : p.status}</Chip></span>
                                        <span className="order-2 sm:order-none w-24 shrink-0 text-right text-sm font-bold tabular-nums text-[#11224E] dark:text-white">{formatCurrency(p.netAmount)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))
            )}
        </section>
    );
}
