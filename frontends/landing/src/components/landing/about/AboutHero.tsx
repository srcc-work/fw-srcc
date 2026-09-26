"use client";

import Image from "next/image";
import { Hat1, CalendarTime } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Pill {
    dot: string;
    label: string;
}

interface AboutHeroContent {
    badgeText: string;
    headline: string;
    description: string;
    pills: Pill[];
    primaryCta: string;
    secondaryCta: string;
    mentoredBadge: string;
    leaderEyebrow: string;
    leaderName: string;
    leaderRole: string;
    quote: string;
}

const DEFAULT_ABOUT_HERO: AboutHeroContent = {
    badgeText: "Commerce coaching since 1998",
    headline: "Built for rigour, run for the top 1% of Commerce aspirants.",
    description:
        "SRCC was founded on one unbending rule: small cohorts, named faculty, and every class recorded and measured - not mass-produced batches with rotating assistants.",
    pills: [
        { dot: "bg-emerald-600", label: "Max 40 students per cohort" },
        { dot: "bg-[#F87B1B]", label: "Named Commerce faculty board" },
        { dot: "bg-[#11224E]", label: "96% test-series completion" },
    ],
    primaryCta: "Explore Achiever & Pace batches",
    secondaryCta: "Book a campus walkthrough",
    mentoredBadge: "840+ students mentored directly",
    leaderEyebrow: "Academic leadership",
    leaderName: "Prof. Arvind Sinha",
    leaderRole: "Founding Director & Accounts Chair",
    quote: "“Commerce isn’t a memory subject. We teach students to read a balance sheet the way an auditor would - with judgement, not just recall.”",
};

export function AboutHero() {
    const content = useLandingSection("about", "hero", DEFAULT_ABOUT_HERO);
    if (!content) return null;
    const { badgeText, headline, description, pills, primaryCta, secondaryCta, mentoredBadge, leaderEyebrow, leaderName, leaderRole, quote } = content;
    return (
        <section id="overview" className="scroll-mt-20 bg-white">
            <Container className="pt-12 pb-14 md:pt-16 md:pb-20">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                    <span className="text-[#F87B1B]">SRCC</span>
                    <span className="mx-2 opacity-60">/</span>
                    About
                    <span className="mx-2 opacity-60">/</span>
                    {badgeText}
                </p>
                <h1 className="mt-5 max-w-5xl text-4xl sm:text-5xl md:text-6xl font-black leading-[1.04] tracking-tight text-[#11224E]">
                    {headline}
                </h1>

                <div className="mt-12 grid gap-10 border-t border-[#11224E] pt-10 lg:grid-cols-12 lg:gap-12">
                    <figure className="lg:col-span-3 max-w-xs">
                        <div className="relative aspect-[4/5] overflow-hidden rounded-md bg-slate-100">
                            <Image
                                src="/about/faculty-founder.jpg"
                                alt="Prof. Arvind Sinha, Founding Director"
                                fill
                                sizes="(min-width: 1024px) 25vw, 320px"
                                className="object-cover object-top"
                            />
                        </div>
                        <figcaption className="mt-3 text-xs leading-snug">
                            <span className="block font-bold uppercase tracking-[0.14em] text-[#F87B1B]">{leaderEyebrow}</span>
                            <span className="mt-1 block text-sm font-bold text-[#11224E]">{leaderName}</span>
                            <span className="block text-slate-500">{leaderRole}</span>
                        </figcaption>
                    </figure>

                    <div className="lg:col-span-5">
                        <p className="text-base md:text-lg leading-relaxed text-slate-600">{description}</p>
                        <blockquote className="mt-6 text-sm md:text-base italic leading-relaxed text-[#11224E]">{quote}</blockquote>
                        <div className="mt-8 flex flex-col sm:flex-row gap-3">
                            <Button href="/#programs" size="lg" variant="secondary" icon={<Hat1 />}>
                                {primaryCta}
                            </Button>
                            <Button href="/contact" variant="outline" size="lg" icon={<CalendarTime />}>
                                {secondaryCta}
                            </Button>
                        </div>
                    </div>

                    <ol className="lg:col-span-4 border-t border-slate-300">
                        {[...pills.map((p) => p.label), mentoredBadge].map((fact, i) => (
                            <li key={fact} className="flex items-baseline gap-4 border-b border-slate-300 py-4">
                                <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                                <span className="text-sm font-bold text-[#11224E]">{fact}</span>
                            </li>
                        ))}
                    </ol>
                </div>
            </Container>
        </section>
    );
}
