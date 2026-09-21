"use client";

import { CalendarTime, CertificateBadge1, Hat1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";
import { HeroIllustration } from "./HeroIllustration";

interface HeroContent {
    badgeLabel: string;
    enrolledLabel: string;
    headlinePrefix: string;
    headlineHighlight: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
    trustBullets: string[];
    statBadgeTitle: string;
    statBadgeSubtitle: string;
}

const DEFAULT_HERO: HeroContent = {
    badgeLabel: "Commerce coaching, Achiever & Pace",
    enrolledLabel: "840+ students enrolled",
    headlinePrefix: "Engineered for the top ranks. ",
    headlineHighlight: "Commerce mastery, with rigor.",
    description:
        "Small-cohort live classes over a shared whiteboard, auto-recorded so no lecture is ever missed, topic-tracked course plans, and weak-point test analysis - everything an Achiever or Pace aspirant needs from admission to result day.",
    primaryCta: "Book free counselling",
    secondaryCta: "Explore Achiever & Pace batches",
    trustBullets: [
        "Capped 45-student cohorts, not mega-batches",
        "Direct faculty mentorship, every subject",
        "Every live class auto-recorded, zero missed lectures",
    ],
    statBadgeTitle: "96% test-series completion",
    statBadgeSubtitle: "Across all Achiever cohorts",
};

export default function Hero() {
    const content = useLandingSection("home", "hero", DEFAULT_HERO);
    if (!content) return null;
    const { badgeLabel, enrolledLabel, headlinePrefix, headlineHighlight, description, primaryCta, secondaryCta, trustBullets, statBadgeTitle, statBadgeSubtitle } = content;

    return (
        <div id="home" className="relative overflow-hidden bg-white border-b border-slate-200 scroll-mt-20">
            <Container className="relative pt-12 pb-16 md:pt-16 md:pb-20 grid lg:grid-cols-12 gap-12 items-center">
                <div className="lg:col-span-7 space-y-6">
                    <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-[0_1px_2px_rgba(17,34,78,0.04)]">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F87B1B]" />
                        <span className="text-xs font-bold tracking-wide text-[#11224E] uppercase">{badgeLabel}</span>
                        <span className="text-slate-300">&bull;</span>
                        <span className="text-xs font-semibold text-emerald-700">{enrolledLabel}</span>
                    </div>

                    <h1 className="text-4xl sm:text-5xl md:text-[3.25rem] font-extrabold text-[#11224E] leading-[1.1] tracking-tight">
                        {headlinePrefix}
                        <span className="text-[#F87B1B]">{headlineHighlight}</span>
                    </h1>

                    <p className="text-slate-600 text-base md:text-lg max-w-xl leading-relaxed">
                        {description}
                    </p>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                        <Button href="/register" size="lg" icon={<CalendarTime />} iconPosition="left">
                            {primaryCta}
                        </Button>
                        <Button href="/#programs" variant="outline" size="lg" icon={<Hat1 />} iconPosition="left">
                            {secondaryCta}
                        </Button>
                    </div>

                    <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-600 pt-2">
                        {trustBullets.map((b) => (
                            <li key={b} className="flex items-center gap-2">
                                <CertificateBadge1 className="w-4 h-4 text-emerald-600" />
                                <span>{b}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="lg:col-span-5 relative">
                    <HeroIllustration />

                    <div className="absolute -bottom-5 -left-5 bg-white text-slate-900 p-3.5 rounded-xl border border-slate-200 shadow-xl max-w-xs hidden sm:flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#F87B1B] text-white flex items-center justify-center shrink-0">
                            <CertificateBadge1 className="w-6 h-6" />
                        </div>
                        <div className="text-left leading-tight">
                            <p className="text-xs font-black text-[#11224E]">{statBadgeTitle}</p>
                            <p className="text-[11px] font-medium text-slate-600">{statBadgeSubtitle}</p>
                        </div>
                    </div>
                </div>
            </Container>
        </div>
    );
}
