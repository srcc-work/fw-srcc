/** Full-bleed stat strip with column dividers - reused wherever a dense "N
 * stats side by side" band is needed (homepage, about page, team page).
 * `tone="dark"` (default) is for navy backgrounds, `tone="light"` for white/
 * surface backgrounds. */
export function DividedStats({
    stats,
    tone = "dark",
}: {
    stats: { value: string; label: string; caption?: string }[];
    tone?: "dark" | "light";
}) {
    const valueColor = tone === "dark" ? "text-white" : "text-[#11224E]";
    const labelColor = tone === "dark" ? "text-slate-400" : "text-slate-500";
    const captionColor = tone === "dark" ? "text-slate-300" : "text-slate-400";
    const divideColor = tone === "dark" ? "divide-white/10" : "divide-slate-200";

    return (
        <div
            className={`grid grid-cols-2 gap-8 md:gap-4 divide-y md:divide-y-0 md:divide-x ${divideColor}`}
            style={{ gridTemplateColumns: `repeat(${Math.min(stats.length, 4)}, minmax(0, 1fr))` }}
        >
            {stats.map((stat) => (
                <div key={stat.label} className="pt-4 md:pt-0 md:px-6 first:md:pl-0 text-center md:text-left space-y-1">
                    <p className={`text-3xl sm:text-4xl font-extrabold tracking-tight ${valueColor}`}>{stat.value}</p>
                    <p className={`text-xs uppercase font-bold tracking-wider ${labelColor}`}>{stat.label}</p>
                    {stat.caption && <p className={`text-[11px] font-medium ${captionColor}`}>{stat.caption}</p>}
                </div>
            ))}
        </div>
    );
}
