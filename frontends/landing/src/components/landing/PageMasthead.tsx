import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";

export interface MastheadIndexItem {
    label: string;
    href: string;
}

/** Left-aligned page header for every inner page: a small path line, a
 * large headline, the lede on the left and an "On this page" numbered
 * index on the right. Replaces the old centred navy banner. */
export function PageMasthead({
    id = "overview",
    path,
    title,
    lede,
    index,
    actions,
    children,
}: {
    id?: string;
    path: string;
    title: ReactNode;
    lede?: string;
    index?: MastheadIndexItem[];
    actions?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <section id={id} className="scroll-mt-20 bg-white">
            <Container className="pt-12 pb-12 md:pt-16 md:pb-16">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    <span className="text-[#F87B1B]">SRCC</span>
                    <span className="mx-2 opacity-60">/</span>
                    {path}
                </p>
                <h1 className="mt-5 max-w-5xl text-4xl sm:text-5xl md:text-6xl font-black leading-[1.04] tracking-tight text-[#11224E]">
                    {title}
                </h1>
                <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-16">
                    <div className="lg:col-span-7">
                        {lede && <p className="max-w-2xl text-base md:text-lg leading-relaxed text-slate-600">{lede}</p>}
                        {actions && <div className="mt-6 flex flex-col sm:flex-row gap-3">{actions}</div>}
                        {children}
                    </div>
                    {index && index.length > 0 && (
                        <nav aria-label="On this page" className="lg:col-span-5 hidden md:block">
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 mb-3">On this page</p>
                            <ol className="border-t border-slate-200">
                                {index.map((item, i) => (
                                    <li key={item.href} className="border-b border-slate-200">
                                        <a
                                            href={item.href}
                                            className="flex items-baseline gap-4 py-2.5 text-sm font-semibold text-[#11224E] hover:text-[#F87B1B] transition-colors"
                                        >
                                            <span className="w-6 text-xs tabular-nums text-slate-400">{String(i + 1).padStart(2, "0")}</span>
                                            {item.label}
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </nav>
                    )}
                </div>
            </Container>
        </section>
    );
}
