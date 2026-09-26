"use client";

interface FeeSummaryProps {
    dueAmount: number;
    dueCount: number;
    paidCount: number;
    nextDueDate: string | null;
}

/** One statement strip: the amount owed dominates on the left, the counts sit
 * right as plain figures. Replaces a row of three equal stat cards. */
export function FeeSummary({ dueAmount, dueCount, paidCount, nextDueDate }: FeeSummaryProps) {
    return (
        <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Outstanding balance</p>
                <p className="mt-1 text-4xl font-bold tabular-nums text-[#11224E] dark:text-white">
                    ₹{dueAmount.toLocaleString("en-IN")}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                    {nextDueDate
                        ? `Next payment due ${new Date(nextDueDate).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })}`
                        : "Nothing due right now"}
                </p>
            </div>
            <dl className="flex gap-8 text-sm">
                <div>
                    <dt className="text-slate-500">Installments due</dt>
                    <dd className="text-xl font-bold tabular-nums text-[#11224E] dark:text-white">{dueCount}</dd>
                </div>
                <div>
                    <dt className="text-slate-500">Paid so far</dt>
                    <dd className="text-xl font-bold tabular-nums text-[#11224E] dark:text-white">{paidCount}</dd>
                </div>
            </dl>
        </section>
    );
}
