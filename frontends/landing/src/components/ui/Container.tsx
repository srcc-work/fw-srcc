import type { ReactNode } from "react";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
    return <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;
}

/** Full-width section wrapper - vertical rhythm lives here so every section
 * on the page shares the same padding scale instead of each one inventing
 * its own py-*. */
export function Section({
    children,
    className = "",
    id,
    tone = "white",
}: {
    children: ReactNode;
    className?: string;
    id?: string;
    tone?: "white" | "surface" | "navy";
}) {
    const toneClass = {
        white: "bg-white",
        surface: "bg-[#F4F6FB]",
        navy: "bg-[#11224E]",
    }[tone];
    return (
        <section id={id} className={`py-16 md:py-24 scroll-mt-20 ${toneClass} ${className}`}>
            <Container>{children}</Container>
        </section>
    );
}
