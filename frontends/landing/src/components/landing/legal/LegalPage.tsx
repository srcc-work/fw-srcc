import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";

interface LegalSection {
    heading: string;
    body: ReactNode;
}

// Shared prose shell for /privacy and /terms - same title/updated-date
// header and numbered-section rhythm on both, so it lives here once rather
// than duplicated per page.
export function LegalPage({
    title,
    updated,
    intro,
    sections,
}: {
    title: string;
    updated: string;
    intro: string;
    sections: LegalSection[];
}) {
    return (
        <section className="bg-white border-b border-slate-200 py-14 md:py-20">
            <Container className="max-w-3xl">
                <h1 className="font-extrabold text-3xl sm:text-4xl text-[#11224E] tracking-tight mb-3">
                    {title}
                </h1>
                <p className="text-sm font-semibold text-slate-500 mb-8">Last updated: {updated}</p>
                <p className="text-slate-600 text-base leading-relaxed mb-10">{intro}</p>

                <div className="flex flex-col gap-8">
                    {sections.map((s, i) => (
                        <div key={s.heading} className="border-t border-slate-200 pt-6">
                            <h2 className="font-bold text-lg text-[#11224E] mb-2.5">
                                {i + 1}. {s.heading}
                            </h2>
                            <div className="text-slate-600 text-sm leading-relaxed [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5">
                                {s.body}
                            </div>
                        </div>
                    ))}
                </div>
            </Container>
        </section>
    );
}
