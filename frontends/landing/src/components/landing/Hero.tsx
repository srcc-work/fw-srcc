"use client";

import { CalendarTime, Hat1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";
import { HeroGraphic } from "./HeroGraphic";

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

const HOME_INDEX = [
    { label: "Classes", href: "#programs" },
    { label: "Platform", href: "#features" },
    { label: "In numbers", href: "#numbers" },
    { label: "Results", href: "#testimonials" },
    { label: "Portals", href: "#personas" },
    { label: "Questions", href: "#faq" },
];

export default function Hero() {
    const content = useLandingSection("home", "hero", DEFAULT_HERO);
    if (!content) return null;
    const { badgeLabel, enrolledLabel, headlinePrefix, headlineHighlight, description, primaryCta, secondaryCta, trustBullets, statBadgeTitle, statBadgeSubtitle } = content;

    return (
        <section id="home" className="scroll-mt-20 bg-white">
            <Container className="pt-10 pb-14 md:pt-14 md:pb-20">
                <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-slate-300 pb-4">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#11224E]">
                        {badgeLabel}
                        <span className="mx-3 text-slate-300">/</span>
                        <span className="text-emerald-600">{enrolledLabel}</span>
                    </p>
                    <nav aria-label="Sections" className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-500">
                        {HOME_INDEX.map((item, i) => (
                            <a key={item.href} href={item.href} className="hover:text-[#F87B1B] transition-colors">
                                <span className="tabular-nums text-slate-400 mr-1.5">{String(i + 1).padStart(2, "0")}</span>
                                {item.label}
                            </a>
                        ))}
                    </nav>
                </div>

                <h1 className="mt-10 md:mt-14 max-w-5xl text-[2.6rem] sm:text-6xl lg:text-7xl font-black leading-[1.02] tracking-tight text-[#11224E]">
                    {headlinePrefix}
                    <span className="text-[#F87B1B]">{headlineHighlight}</span>
                </h1>

                <div className="mt-10 md:mt-14 grid gap-10 lg:grid-cols-12 lg:gap-14">
                    <div className="lg:col-span-6 lg:pt-2">
                        <p className="text-base md:text-lg leading-relaxed text-slate-600 max-w-xl">{description}</p>
                        <div className="mt-8 flex flex-col sm:flex-row gap-3">
                            <Button href="/register" size="lg" variant="secondary" icon={<CalendarTime />} iconPosition="left">
                                {primaryCta}
                            </Button>
                            <Button href="#programs" variant="outline" size="lg" icon={<Hat1 />} iconPosition="left">
                                {secondaryCta}
                            </Button>
                        </div>
                    </div>

                    <aside className="lg:col-span-6 rounded-lg bg-[#11224E] text-white overflow-hidden">
                        <div className="grid sm:grid-cols-5">
                            <div className="sm:col-span-2 bg-[#0A1836] p-5 flex items-center justify-center">
                                <HeroGraphic />
                            </div>
                            <div className="sm:col-span-3 p-6 md:p-7">
                                <p className="text-4xl md:text-5xl font-black tracking-tight tabular-nums">{statBadgeTitle.split(" ")[0]}</p>
                                <p className="mt-1 text-sm font-bold text-[#F87B1B]">{statBadgeTitle.split(" ").slice(1).join(" ")}</p>
                                <p className="mt-1 text-xs text-slate-300">{statBadgeSubtitle}</p>
                            </div>
                        </div>
                        <ol className="border-t border-white/15">
                            {trustBullets.map((b, i) => (
                                <li key={b} className="flex items-baseline gap-4 px-6 md:px-7 py-3.5 border-b border-white/15 last:border-b-0">
                                    <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                                    <span className="text-sm font-medium text-slate-100">{b}</span>
                                </li>
                            ))}
                        </ol>
                    </aside>
                </div>
            </Container>
        </section>
    );
}
