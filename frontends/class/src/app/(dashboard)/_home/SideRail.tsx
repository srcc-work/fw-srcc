"use client";
import Link from "next/link";
import { Panel } from "@/components/ui/Panel";
import { fmtDate, inr } from "@/lib/format";

export interface SubjectProgress {
    subject: string;
    done: number;
    total: number;
    pct: number;
}

/** What is still to be paid, and by when. */
export function FeeLine({ total, count, next, loading }: { total: number; count: number; next?: { dueDate: string; amount: number }; loading: boolean }) {
    const late = !!next && new Date(next.dueDate) < new Date();
    return (
        <Panel title="Fees" href="/fees" linkLabel="Fee details">
            {loading ? <p className="text-sm text-slate-500 dark:text-slate-400">Loading...</p> : count === 0 ? <p className="text-sm text-slate-600 dark:text-slate-300">Everything is paid.</p> : (
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className="text-3xl font-bold tabular-nums text-[#11224E] dark:text-white">{inr(total)}</p>
                        <p className={`mt-1 text-sm ${late ? "font-semibold text-red-600 dark:text-red-400" : "text-slate-600 dark:text-slate-300"}`}>{late ? "Was due" : "Next due"} {fmtDate(next!.dueDate)}, {count} payment{count === 1 ? "" : "s"} left</p>
                    </div>
                    <Link href="/fees" className="press press-orange inline-flex min-h-10 items-center rounded-lg bg-[#F87B1B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#E06A0F]">Pay now</Link>
                </div>
            )}
        </Panel>
    );
}

/** Per-subject exercise completion as rows of label / bar / percentage. */
export function PracticeLedger({ rows }: { rows: SubjectProgress[] }) {
    return (
        <Panel title="Tests by subject" href="/exercises" linkLabel="All tests">
            {rows.length === 0 ? (
                <p className="text-sm text-slate-500">No active subjects yet.</p>
            ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((r) => (
                        <li key={r.subject} className="py-3 first:pt-0 last:pb-0">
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
        </Panel>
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
        <Panel title="Recent scores" href="/performance" linkLabel="Performance">
            {rows.length === 0 ? (
                <p className="text-sm text-slate-500">No tests completed yet.</p>
            ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((r) => {
                        const pct = r.maxScore ? Math.round((r.score / r.maxScore) * 100) : 0;
                        return (
                            <li key={r.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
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
        </Panel>
    );
}
