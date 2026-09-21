"use client";

import { ArrowRight, Download1, CheckCircle1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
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
        <div id="careers" className="bg-[#11224E] py-16 scroll-mt-20">
            <Container>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    <div className="lg:col-span-8">
                        <Badge variant="orange" className="mb-4">{badgeText}</Badge>
                        <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                            {title}
                        </h2>
                        <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                            {description}
                        </p>
                        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold text-white/90">
                            {perks.map((p) => (
                                <div key={p} className="flex items-center gap-1.5">
                                    <CheckCircle1 className="w-4 h-4 text-[#F87B1B]" />
                                    <span>{p}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="lg:col-span-4 flex flex-col gap-3">
                        <Button href="/apply-to-teach" size="lg" icon={<ArrowRight />} className="w-full">
                            {primaryCta}
                        </Button>
                        <Button href="/contact" variant="outline" size="lg" icon={<Download1 />} className="w-full !bg-white/10 !text-white !border-white/20 hover:!bg-white/20">
                            {secondaryCta}
                        </Button>
                    </div>
                </div>
            </Container>
        </div>
    );
}
