"use client";

import Image from "next/image";
import { CertificateBadge1, Crown1, Hat1, CalendarTime } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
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
        { dot: "bg-emerald-500", label: "Max 40 students per cohort" },
        { dot: "bg-[#F87B1B]", label: "Named Commerce faculty board" },
        { dot: "bg-blue-500", label: "96% test-series completion" },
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
        <section id="overview" className="relative bg-[#F4F6FB] border-b border-slate-200 pt-8 pb-16 lg:pt-10 lg:pb-20 scroll-mt-20">
            <Container>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
                    <div className="lg:col-span-7 space-y-6">
                        <Badge variant="orange">
                            <CertificateBadge1 className="w-4 h-4" />
                            {badgeText}
                        </Badge>
                        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#11224E] leading-[1.15] tracking-tight">
                            {headline}
                        </h1>
                        <p className="text-slate-600 text-base sm:text-lg leading-relaxed max-w-2xl">
                            {description}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            {pills.map((p) => (
                                <div
                                    key={p.label}
                                    className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-lg border border-slate-200 shadow-sm text-xs font-semibold text-[#11224E]"
                                >
                                    <span className={`w-2 h-2 rounded-full ${p.dot}`} />
                                    {p.label}
                                </div>
                            ))}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3">
                            <Button href="/#programs" size="lg" icon={<Hat1 />}>
                                {primaryCta}
                            </Button>
                            <Button href="/contact" variant="outline" size="lg" icon={<CalendarTime />}>
                                {secondaryCta}
                            </Button>
                        </div>
                    </div>

                    <div className="lg:col-span-5">
                        <div className="relative bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
                            <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                                <Image
                                    src="/about/faculty-founder.jpg"
                                    alt="Prof. Arvind Sinha, Founding Director"
                                    fill
                                    className="object-cover object-top"
                                />
                                <div className="absolute inset-x-0 bottom-0 h-28 bg-[#11224E]/70" />
                                <div className="absolute top-4 right-4 bg-white/95 border border-slate-200 px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-1.5">
                                    <Crown1 className="w-4 h-4 text-amber-500" />
                                    <span className="text-xs font-bold text-[#11224E]">{mentoredBadge}</span>
                                </div>
                                <div className="absolute bottom-4 left-4 right-4 text-white">
                                    <p className="text-xs font-bold uppercase tracking-wider text-[#F87B1B]">{leaderEyebrow}</p>
                                    <h3 className="text-xl font-bold leading-tight">{leaderName}</h3>
                                    <p className="text-xs text-slate-300">{leaderRole}</p>
                                </div>
                            </div>
                            <div className="p-5 bg-white border-t border-slate-200">
                                <p className="text-xs sm:text-sm italic text-slate-600 leading-relaxed">
                                    {quote}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </Container>
        </section>
    );
}
