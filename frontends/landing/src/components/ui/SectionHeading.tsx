export function SectionHeading({
    eyebrow,
    title,
    subtitle,
    align = "center",
    tone = "light",
}: {
    eyebrow?: string;
    title: string;
    subtitle?: string;
    align?: "center" | "left";
    tone?: "light" | "dark";
}) {
    const alignClass = align === "center" ? "text-center mx-auto" : "text-left";
    const titleColor = tone === "dark" ? "text-white" : "text-[#11224E]";
    const subtitleColor = tone === "dark" ? "text-slate-300" : "text-slate-500";
    return (
        <div className={`max-w-2xl mb-12 md:mb-16 ${alignClass}`}>
            {eyebrow && (
                <p className="text-xs font-bold uppercase tracking-wider text-[#F87B1B] mb-3">{eyebrow}</p>
            )}
            <h2 className={`text-3xl md:text-4xl font-extrabold tracking-tight ${titleColor}`}>{title}</h2>
            {subtitle && <p className={`mt-4 text-base md:text-lg ${subtitleColor}`}>{subtitle}</p>}
        </div>
    );
}
