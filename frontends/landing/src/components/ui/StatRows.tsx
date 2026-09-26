/** Large-numeral stat list: one ruled row per stat (numeral left, label +
 * caption right), two columns on desktop. Reused wherever a "N headline
 * numbers" block is needed (home, about, team). */
export function StatRows({
    stats,
    tone = "light",
}: {
    stats: { value: string; label: string; caption?: string }[];
    tone?: "light" | "dark";
}) {
    const dark = tone === "dark";
    return (
        <dl className={`grid md:grid-cols-2 md:gap-x-16 border-t ${dark ? "border-white/15" : "border-slate-200"}`}>
            {stats.map((s) => (
                <div
                    key={s.label}
                    className={`flex items-baseline gap-5 sm:gap-8 border-b py-6 ${dark ? "border-white/15" : "border-slate-200"}`}
                >
                    <dd className={`order-1 w-32 sm:w-44 shrink-0 text-4xl sm:text-5xl font-black tracking-tight tabular-nums ${dark ? "text-white" : "text-[#11224E]"}`}>
                        {s.value}
                    </dd>
                    <dt className="order-2 min-w-0">
                        <span className={`block text-sm font-bold ${dark ? "text-white" : "text-[#11224E]"}`}>{s.label}</span>
                        {s.caption && (
                            <span className={`mt-0.5 block text-xs leading-snug ${dark ? "text-slate-300" : "text-slate-500"}`}>{s.caption}</span>
                        )}
                    </dt>
                </div>
            ))}
        </dl>
    );
}
