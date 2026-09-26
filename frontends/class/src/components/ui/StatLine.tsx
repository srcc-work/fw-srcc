interface StatLineProps {
    items: { label: string; value: string | number }[];
}

/** Compact one-row ledger of figures: numerals over small labels, separated by
 * hairlines. Replaces uniform stat-card grids. */
export function StatLine({ items }: StatLineProps) {
    return (
        <dl className="flex flex-wrap gap-x-px gap-y-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
            {items.map((item) => (
                <div key={item.label} className="flex min-w-[8rem] flex-1 flex-col gap-0.5 bg-white px-5 py-3 dark:bg-slate-900">
                    <dd className="order-1 text-2xl font-bold tabular-nums text-[#11224E] dark:text-white">{item.value}</dd>
                    <dt className="order-2 text-xs font-medium uppercase tracking-wider text-slate-500">{item.label}</dt>
                </div>
            ))}
        </dl>
    );
}
