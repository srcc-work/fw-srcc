"use client";
// Identical in teach, class and admin: change all three.
import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "@tailgrids/icons";

/** Which rows are showing, and the way to the others. Draws nothing when everything fits on one page. */
export function Pager({ page, size, total, onPage, className = "" }: { page: number; size: number; total: number; onPage: (page: number) => void; className?: string }) {
    const pages = Math.ceil(total / size);
    if (pages <= 1) return null;
    const near = [1, page - 1, page, page + 1, pages].filter((p, i, all) => p >= 1 && p <= pages && all.indexOf(p) === i).sort((a, b) => a - b);
    const step = "flex size-9 items-center justify-center rounded-lg border border-slate-200 text-[#11224E] transition-colors enabled:hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-white dark:enabled:hover:bg-slate-800";
    return (
        <nav aria-label="Pages" className={`flex flex-wrap items-center justify-between gap-3 pt-4 ${className}`}>
            <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400" aria-live="polite">{(page - 1) * size + 1} to {Math.min(page * size, total)} of {total}</p>
            <div className="flex items-center gap-1.5">
                <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className={step}><ChevronLeft size={16} /></button>
                {near.map((p, i) => (
                    <span key={p} className="flex items-center gap-1.5">
                        {i > 0 && p - near[i - 1] > 1 && <span className="px-0.5 text-slate-400">…</span>}
                        <button type="button" onClick={() => onPage(p)} aria-label={`Page ${p}`} aria-current={p === page ? "page" : undefined}
                            className={`h-9 min-w-9 rounded-lg px-2 text-sm font-semibold tabular-nums ${p === page ? "bg-[#11224E] text-white dark:bg-[#F87B1B]" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}>{p}</button>
                    </span>
                ))}
                <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={step}><ChevronRight size={16} /></button>
            </div>
        </nav>
    );
}

/** Pages for a list that is already loaded. `resetKey` is whatever the list is filtered by;
 * `focus` is the position of a row that must be visible at first, for links to one item. */
export function usePages<T>(rows: T[], { size = 10, resetKey = "", focus = -1 }: { size?: number; resetKey?: string; focus?: number } = {}) {
    const [at, setAt] = useState<{ key: string; page: number } | null>(null);
    const wanted = at?.key === resetKey ? at.page : !at && focus >= 0 ? Math.floor(focus / size) + 1 : 1;
    const page = Math.min(wanted, Math.max(1, Math.ceil(rows.length / size)));
    return {
        shown: rows.slice((page - 1) * size, page * size),
        pager: <Pager page={page} size={size} total={rows.length} onPage={(p) => setAt({ key: resetKey, page: p })} />,
    };
}

/** `usePages` for use inside markup: `<Paged rows={rows}>{(shown) => <ul>...</ul>}</Paged>`. */
export function Paged<T>({ rows, children, ...options }: { rows: T[]; size?: number; resetKey?: string; focus?: number; children: (shown: T[]) => ReactNode }) {
    const { shown, pager } = usePages(rows, options);
    return <div className="min-w-0">{children(shown)}{pager}</div>;
}
