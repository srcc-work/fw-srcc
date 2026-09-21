"use client";

import { useState } from "react";
import { UserMultiple1, Crown1, CertificateBadge1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
import { DividedStats } from "@/components/ui/DividedStats";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Stat {
    value: string;
    label: string;
    caption: string;
}

interface TeamHeroContent {
    badgeText: string;
    headlinePrefix: string;
    headlineHighlight: string;
    description: string;
    statCardTitle: string;
    statCardSubtitle: string;
    statBannerTitle: string;
    statBannerSubtitle: string;
    stats: Stat[];
    departments: string[];
}

const DEFAULT_TEAM_HERO: TeamHeroContent = {
    badgeText: "Academic faculty council · 100% named chairs",
    headlinePrefix: "Mentored by SRCC's foremost",
    headlineHighlight: "Commerce faculty.",
    description:
        "At SRCC, teaching is a full-time academic craft. Unlike institutes that rotate hourly contract instructors, every subject wing is led by a permanent, named chair - with a strict 1:15 mentor-to-student ratio and a daily doubt desk.",
    statCardTitle: "100% in-house",
    statCardSubtitle: "Zero visiting or freelance faculty",
    statBannerTitle: "96% completion",
    statBannerSubtitle: "Test-series across all cohorts",
    stats: [
        { value: "12", label: "Permanent faculty chairs", caption: "Dedicated, full-time educators" },
        { value: "100%", label: "Named, in-house faculty", caption: "Zero rotating guest lecturers" },
        { value: "16+ yrs", label: "Avg. council tenure", caption: "Deep institutional memory" },
        { value: "840+", label: "Students mentored", caption: "Across Achiever & Pace" },
    ],
    departments: ["All chairs (12)", "Academic leadership", "Accounts", "Business Studies", "Economics & Applied Maths"],
};

export function TeamHero() {
    const content = useLandingSection("team", "hero", DEFAULT_TEAM_HERO);
    const [active, setActive] = useState(DEFAULT_TEAM_HERO.departments[0]);
    if (!content) return null;
    const { badgeText, headlinePrefix, headlineHighlight, description, statCardTitle, statCardSubtitle, statBannerTitle, statBannerSubtitle, stats, departments } = content;

    return (
        <section id="overview" className="bg-[#F4F6FB] border-b border-slate-200 pt-12 pb-10 scroll-mt-20">
            <Container>
                <Badge variant="orange" className="mb-6">
                    <CertificateBadge1 className="w-4 h-4" />
                    {badgeText}
                </Badge>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
                    <div className="lg:col-span-8">
                        <h1 className="text-3xl sm:text-5xl font-extrabold text-[#11224E] tracking-tight leading-[1.12]">
                            {headlinePrefix} <span className="text-[#F87B1B]">{headlineHighlight}</span>
                        </h1>
                        <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-3xl leading-relaxed">
                            {description}
                        </p>
                    </div>
                    <div className="lg:col-span-4 flex flex-col gap-3">
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                            <UserMultiple1 className="w-8 h-8 text-[#F87B1B] shrink-0" />
                            <div>
                                <p className="text-lg font-extrabold text-[#11224E]">{statCardTitle}</p>
                                <p className="text-xs text-slate-500 leading-snug">{statCardSubtitle}</p>
                            </div>
                        </div>
                        <div className="bg-[#11224E] p-4 rounded-xl text-white shadow-sm flex items-center gap-3">
                            <Crown1 className="w-8 h-8 text-[#F87B1B] shrink-0" />
                            <div>
                                <p className="text-lg font-extrabold">{statBannerTitle}</p>
                                <p className="text-xs text-slate-300 leading-snug">{statBannerSubtitle}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mt-10 pt-8 border-t border-slate-200">
                    <DividedStats stats={stats} tone="light" />
                </div>

                <div className="mt-8 flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="text-xs font-bold uppercase text-slate-500 tracking-wider mr-1 shrink-0">
                        Department:
                    </span>
                    {departments.map((d) => (
                        <button
                            key={d}
                            type="button"
                            onClick={() => setActive(d)}
                            className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                                active === d
                                    ? "bg-[#11224E] text-white shadow-sm"
                                    : "bg-white text-slate-600 border border-slate-200 hover:text-[#11224E]"
                            }`}
                        >
                            {d}
                        </button>
                    ))}
                </div>
            </Container>
        </section>
    );
}
