"use client";
import type { ReactNode } from "react";

export interface RibbonMetric {
    key: string;
    label: string;
    value: ReactNode;
    hint?: string;
    /** Native tooltip, for the longer explanation a ribbon cell has no room for. */
    title?: string;
    onClick?: () => void;
}

/** One continuous strip with hairline dividers - deliberately not a row of
 * separate stat cards. Reflows 4-up to 2x2 on narrow screens. */
const LG_COLS: Record<number, string> = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

export function MetricRibbon({ metrics }: { metrics: RibbonMetric[] }) {
    return (
        <dl className={`grid grid-cols-2 ${LG_COLS[metrics.length] ?? "lg:grid-cols-4"} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden`}>
            {metrics.map((m, i) => {
                const isLast = i === metrics.length - 1;
                const borders = [
                    i % 2 === 0 && !isLast ? "border-r" : "",
                    i < metrics.length - (metrics.length % 2 === 0 ? 2 : 1) ? "border-b lg:border-b-0" : "",
                    !isLast ? "lg:border-r" : "lg:border-r-0",
                ].join(" ");
                const inner = (
                    <>
                        <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{m.label}</dt>
                        <dd className="mt-1.5 text-2xl font-bold tabular-nums text-[#11224E] dark:text-white leading-none">{m.value}</dd>
                        {m.hint && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">{m.hint}</p>}
                    </>
                );
                const span = isLast && metrics.length % 2 === 1 ? "col-span-2 lg:col-span-1" : "";
                const cell = `${borders} ${span} border-slate-200 dark:border-slate-800 px-5 py-4 text-left min-w-0`;
                return m.onClick ? (
                    <button
                        key={m.key}
                        type="button"
                        onClick={m.onClick}
                        title={m.title}
                        className={`${cell} hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors`}
                    >
                        {inner}
                    </button>
                ) : (
                    <div key={m.key} title={m.title} className={cell}>
                        {inner}
                    </div>
                );
            })}
        </dl>
    );
}
