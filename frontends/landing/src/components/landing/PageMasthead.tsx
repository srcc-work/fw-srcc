import type { ReactNode } from "react";
import { Scene3D } from "@/components/three/Scene3D";
import { Container } from "@/components/ui/Container";

export interface MastheadIndexItem {
    label: string;
    href: string;
}

/** Header of every inner page: navy band with the title and a small 3D scene, then a row
 * of links to the sections of the page and anything page-specific on white. */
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
    const below = !!children || !!index?.length;
    return (
        <section id={id} className="scroll-mt-20 bg-white">
            <div className="relative overflow-hidden bg-[#11224E] text-white">
                <Container className="grid items-center gap-8 pt-12 pb-12 md:min-h-[340px] md:grid-cols-12 md:pt-14 md:pb-14">
                    <div className="relative z-10 md:col-span-8">
                        <p className="text-sm font-bold text-white/70">{path}</p>
                        <h1 className="mt-4 text-4xl font-black leading-[1.06] tracking-tight sm:text-5xl">{title}</h1>
                        {lede && <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/80 md:text-lg">{lede}</p>}
                        {actions && <div className="mt-7 flex flex-col gap-4 sm:flex-row">{actions}</div>}
                    </div>
                    <Scene3D kind="books" className="hidden h-[280px] md:col-span-4 md:block" />
                </Container>
            </div>
            {below && (
                <Container className="py-8 md:py-10">
                    {!!index?.length && (
                        <nav aria-label="On this page" className="flex flex-wrap gap-2.5">
                            {index.map((item) => (
                                <a key={item.href} href={item.href} className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-[#11224E] transition-colors hover:border-[#11224E] hover:bg-[#11224E] hover:text-white">
                                    {item.label}
                                </a>
                            ))}
                        </nav>
                    )}
                    {children}
                </Container>
            )}
        </section>
    );
}
