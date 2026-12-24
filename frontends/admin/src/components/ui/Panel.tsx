import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CheckCircle1 } from "@tailgrids/icons";

/** Titled card used by every dashboard section (identical in teach, class and admin). */
export function Panel({ title, note, href, linkLabel, actions, children, className = "" }: { title: string; note?: string; href?: string; linkLabel?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`raise min-w-0 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${className}`}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-base font-bold text-[#11224E] dark:text-white">{title}</h2>
                    {note && <p className="text-xs text-slate-500 dark:text-slate-400">{note}</p>}
                </div>
                {actions}
                {href && <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-[#11224E] hover:underline dark:text-white">{linkLabel ?? "See all"} <ArrowRight size={14} /></Link>}
            </div>
            {children}
        </section>
    );
}

export interface TodoItem { label: string; count: number; href: string; icon: ReactNode; urgent?: boolean }

/** What is waiting for this person, biggest reason to act first. Rows with nothing waiting are left out. */
export function TodoList({ items, clear }: { items: TodoItem[]; clear: string }) {
    const waiting = items.filter((i) => i.count > 0).sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
    if (waiting.length === 0) {
        return <p className="flex items-center gap-2.5 py-4 text-sm text-slate-600 dark:text-slate-300"><CheckCircle1 size={20} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> {clear}</p>;
    }
    return (
        <ul className="-mx-2 flex flex-col">
            {waiting.map((i) => (
                <li key={i.label}>
                    <Link href={i.href} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-100 dark:hover:bg-white/5">
                        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-white [&>svg]:size-4 ${i.urgent ? "bg-red-600" : "bg-[#11224E] dark:bg-slate-700"}`}>{i.icon}</span>
                        <span className="min-w-0 flex-1 text-sm font-medium text-slate-800 dark:text-slate-100">{i.label}</span>
                        <span className="text-lg font-bold tabular-nums text-[#11224E] dark:text-white">{i.count}</span>
                        <ArrowRight size={14} className="shrink-0 text-slate-400" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}

export function DashboardSkeleton() {
    return <div role="status" className="flex justify-center py-24"><span className="size-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#F87B1B] dark:border-slate-700 dark:border-t-[#F87B1B]" /><span className="sr-only">Loading</span></div>;
}
