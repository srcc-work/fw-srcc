"use client";

import { CalendarTime, CheckCircle1, Hat1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";
import { Scene3D } from "@/components/three/Scene3D";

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
        "Live classes in small batches over a shared whiteboard, auto-recorded so no lecture is ever missed, topic-tracked course plans, and weak-point test analysis - everything an Achiever or Pace aspirant needs from admission to result day.",
    primaryCta: "Book free counselling",
    secondaryCta: "Explore Achiever & Pace batches",
    trustBullets: [
        "Capped 45-student classes, not mega-batches",
        "Direct faculty mentorship, every subject",
        "Every live class auto-recorded, zero missed lectures",
    ],
    statBadgeTitle: "96% test-series completion",
    statBadgeSubtitle: "Across all Achiever classes",
};

export default function Hero() {
    const content = useLandingSection("home", "hero", DEFAULT_HERO);
    if (!content) return null;
    const { badgeLabel, enrolledLabel, headlinePrefix, headlineHighlight, description, primaryCta, secondaryCta, trustBullets, statBadgeTitle, statBadgeSubtitle } = content;

    return (
        <section id="home" className="scroll-mt-20 bg-white">
            <div className="relative overflow-hidden bg-[#11224E] text-white">
                <Container className="grid items-center gap-x-8 gap-y-6 pt-12 pb-28 md:pt-16 lg:min-h-[620px] lg:grid-cols-12 lg:pb-36">
                    <div className="relative z-10 lg:col-span-7">
                        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-bold text-white/85">
                            <span>{badgeLabel}</span>
                            <span className="text-[#F87B1B]">{enrolledLabel}</span>
                        </p>
                        <h1 className="mt-5 text-[2.5rem] font-black leading-[1.05] tracking-tight sm:text-6xl">
                            {headlinePrefix}
                            <span className="text-[#F87B1B]">{headlineHighlight}</span>
                        </h1>
                        <p className="mt-6 max-w-xl text-base leading-relaxed text-white/80 md:text-lg">{description}</p>
                        <div className="mt-8 flex flex-col gap-4 sm:flex-row">
                            <Button href="/register" size="lg" icon={<CalendarTime />} iconPosition="left">{primaryCta}</Button>
                            <Button href="#programs" variant="outline" size="lg" icon={<Hat1 />} iconPosition="left">{secondaryCta}</Button>
                        </div>
                    </div>
                    <Scene3D kind="campus" className="h-[300px] sm:h-[380px] lg:col-span-5 lg:h-[500px]" />
                </Container>
            </div>
            <Container className="relative z-10 -mt-16 pb-14 md:pb-20">
                <div className="raise grid overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
                    <div className="border-b border-slate-200 p-6 lg:border-b-0 lg:border-r">
                        <p className="text-lg font-black leading-snug text-[#11224E]">{statBadgeTitle}</p>
                        <p className="mt-1 text-sm text-slate-600">{statBadgeSubtitle}</p>
                    </div>
                    <ul className="grid gap-x-6 gap-y-4 p-6 sm:grid-cols-3">
                        {trustBullets.map((b) => (
                            <li key={b} className="flex items-start gap-3 text-sm font-medium leading-snug text-[#11224E]">
                                <CheckCircle1 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" /> {b}
                            </li>
                        ))}
                    </ul>
                </div>
            </Container>
        </section>
    );
}
