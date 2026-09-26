import type { ReactNode } from "react";
import { Container } from "./Container";

type FrameTone = "white" | "surface" | "navy";

const TONE: Record<FrameTone, { bg: string; rule: string; title: string; intro: string; label: string }> = {
    white: { bg: "bg-white", rule: "border-slate-200", title: "text-[#11224E]", intro: "text-slate-600", label: "text-[#F87B1B]" },
    surface: { bg: "bg-[#F4F6FB]", rule: "border-slate-200", title: "text-[#11224E]", intro: "text-slate-600", label: "text-[#F87B1B]" },
    navy: { bg: "bg-[#11224E]", rule: "border-white/15", title: "text-white", intro: "text-slate-300", label: "text-[#F87B1B]" },
};

/** Editorial section shell: a hairline rule on top, a numbered label column
 * on the left (sticky on desktop) and the section body on the right. Every
 * landing section shares this one composition so page rhythm stays
 * consistent - `layout="stacked"` puts the label above a full-width body
 * for wide content (tables, photo grids). */
export function SectionFrame({
    id,
    index,
    label,
    title,
    intro,
    tone = "white",
    layout = "split",
    aside,
    children,
}: {
    id?: string;
    index?: string;
    label: string;
    title: string;
    intro?: string;
    tone?: FrameTone;
    layout?: "split" | "stacked";
    /** Extra content under the intro in the label column (e.g. a link). */
    aside?: ReactNode;
    children: ReactNode;
}) {
    const t = TONE[tone];
    const heading = (
        <>
            <p className={`text-xs font-bold uppercase tracking-[0.14em] ${t.label}`}>
                {index && <span className="tabular-nums">{index}</span>}
                {index && <span className="mx-2 opacity-60">/</span>}
                {label}
            </p>
            <h2 className={`mt-4 text-3xl md:text-[2.5rem] font-black leading-[1.08] tracking-tight ${t.title}`}>{title}</h2>
            {intro && <p className={`mt-4 text-base leading-relaxed ${t.intro}`}>{intro}</p>}
            {aside && <div className="mt-6">{aside}</div>}
        </>
    );

    return (
        <section id={id} className={`scroll-mt-20 border-t ${t.rule} ${t.bg} py-16 md:py-24`}>
            <Container>
                {layout === "split" ? (
                    <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
                        <header className="lg:col-span-4 lg:self-start lg:sticky lg:top-24">{heading}</header>
                        <div className="lg:col-span-8">{children}</div>
                    </div>
                ) : (
                    <>
                        <header className="max-w-3xl mb-10 md:mb-14">{heading}</header>
                        {children}
                    </>
                )}
            </Container>
        </section>
    );
}
