"use client";

import { ArrowRight } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";

interface RecruitmentContent {
    badgeText: string;
    title: string;
    description: string;
    perks: string[];
    primaryCta: string;
    secondaryCta: string;
}

const DEFAULT_RECRUITMENT: RecruitmentContent = {
    badgeText: "Academic hiring 2026-27",
    title: "Passionate about Commerce teaching? Join our faculty council.",
    description:
        "SRCC's council runs on named chairs, not rotating contractors - dedicated grading support, zero administrative micromanagement, and a strict 40-student batch cap.",
    perks: [
        "Competitive, transparent compensation bands",
        "Dedicated grading & doubt-desk support staff",
        "Fixed 40-student maximum batches",
    ],
    primaryCta: "Apply to teach at SRCC",
    secondaryCta: "Faculty compensation charter",
};

export function TeamRecruitmentCTA() {
    const content = useLandingSection("team", "recruitment-cta", DEFAULT_RECRUITMENT);
    if (!content) return null;
    const { badgeText, title, description, perks, primaryCta, secondaryCta } = content;
    return (
        <section id="careers" className="scroll-mt-20 bg-[#11224E]">
            <Container className="py-16 md:py-20 grid gap-10 lg:grid-cols-12 lg:gap-16">
                <div className="lg:col-span-7">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F87B1B]">{badgeText}</p>
                    <h2 className="mt-4 text-3xl sm:text-4xl font-black leading-[1.08] tracking-tight text-white">{title}</h2>
                    <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-slate-300">{description}</p>
                    <div className="mt-8 flex flex-col sm:flex-row gap-3">
                        <Button href="/apply-to-teach" size="lg" icon={<ArrowRight />}>
                            {primaryCta}
                        </Button>
                        <Button href="/contact" variant="outline" size="lg" className="!bg-transparent !text-white !border-white/30 hover:!bg-white/10">
                            {secondaryCta}
                        </Button>
                    </div>
                </div>
                <ol className="lg:col-span-5 border-t border-white/20 self-end">
                    {perks.map((p, i) => (
                        <li key={p} className="flex items-baseline gap-4 border-b border-white/20 py-4 text-sm font-semibold text-white">
                            <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                            {p}
                        </li>
                    ))}
                </ol>
            </Container>
        </section>
    );
}
