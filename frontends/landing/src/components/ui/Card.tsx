import type { ReactNode } from "react";

/** Base surface for every card-shaped block on the site (feature tiles,
 * stat tiles, testimonial, pricing tiles) - one shadow/border/radius system
 * so the page reads as one design, not several hand-rolled boxes. */
export function Card({
    children,
    className = "",
    hover = false,
    padding = "md",
}: {
    children: ReactNode;
    className?: string;
    /** Lift + border-tint on hover - for clickable/scannable tiles (features,
     * pricing), not for static content blocks (testimonial, stat tiles). */
    hover?: boolean;
    padding?: "sm" | "md" | "lg" | "none";
}) {
    const paddingClass = { none: "", sm: "p-4", md: "p-6", lg: "p-8 md:p-10" }[padding];
    return (
        <div
            className={`rounded-lg bg-white border border-slate-200 ${
                hover
                    ? "transition-all duration-200 hover:border-[#11224E]/40"
                    : ""
            } ${paddingClass} ${className}`}
        >
            {children}
        </div>
    );
}
