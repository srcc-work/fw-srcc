"use client";
import Link from "next/link";

function RailHeading({ title, href, cta }: { title: string; href?: string; cta?: string }) {
    return (
        <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">{title}</h2>
            {href && (
                <Link href={href} className="text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                    {cta}
                </Link>
            )}
        </div>
    );
}

export interface SubjectProgress {
    subject: string;
    done: number;
    total: number;
    pct: number;
}

/** Fee status as one ledger line: amount left, count right, action beneath. */
export function FeeLine({ pendingTotal, pendingCount }: { pendingTotal: number; pendingCount: number }) {
    const owing = pendingCount > 0;
    return (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-baseline justify-between gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Fees outstanding</span>
                <span className="text-xs text-slate-500">
                    {owing ? `${pendingCount} payment${pendingCount === 1 ? "" : "s"}` : "settled"}
                </span>
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#11224E] dark:text-white">
                ₹{pendingTotal.toLocaleString("en-IN")}
            </p>
            <Link
                href="/fees"
                className={`mt-3 inline-flex w-full items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                    owing
                        ? "bg-[#F87B1B] text-white hover:bg-[#E06A0F]"
                        : "border border-slate-300 dark:border-slate-700 text-[#11224E] dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
            >
                {owing ? "Pay now" : "View fee history"}
            </Link>
        </section>
    );
}

/** Per-subject exercise completion as rows of label / bar / percentage. */
export function PracticeLedger({ rows }: { rows: SubjectProgress[] }) {
    return (
        <section>
            <RailHeading title="Practice" href="/exercises" cta="All exercises" />
            {rows.length === 0 ? (
                <p className="text-sm text-slate-500">No active subjects yet.</p>
            ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    {rows.map((r) => (
                        <li key={r.subject} className="px-4 py-3">
                            <div className="flex items-baseline justify-between gap-2">
                                <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{r.subject}</span>
                                <span className="text-xs tabular-nums text-slate-500">
                                    {r.done}/{r.total} done
                                </span>
                            </div>
                            <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div className="h-full rounded-full bg-[#11224E] dark:bg-[#F87B1B]" style={{ width: `${r.pct}%` }} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export interface ResultRow {
    id: string;
    title: string;
    context: string;
    score: number;
    maxScore: number;
}

/** Recent scores as a compact table: title + context left, score right. */
export function ResultsList({ rows }: { rows: ResultRow[] }) {
    return (
        <section>
            <RailHeading title="Recent scores" href="/exercises" cta="View all" />
            {rows.length === 0 ? (
                <p className="text-sm text-slate-500">No tests completed yet.</p>
            ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                    {rows.map((r) => {
                        const pct = r.maxScore ? Math.round((r.score / r.maxScore) * 100) : 0;
                        return (
                            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{r.title}</p>
                                    <p className="text-xs text-slate-500 truncate">{r.context}</p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-sm font-bold tabular-nums text-[#11224E] dark:text-white">
                                        {r.score}
                                        <span className="font-normal text-slate-400">/{r.maxScore}</span>
                                    </p>
                                    <p className="text-xs tabular-nums text-slate-500">{pct}%</p>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
