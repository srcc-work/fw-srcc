"use client";

import { PageMasthead } from "@/components/landing/PageMasthead";
import { StatRows } from "@/components/ui/StatRows";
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
    if (!content) return null;
    const { badgeText, headlinePrefix, headlineHighlight, description, statCardTitle, statCardSubtitle, statBannerTitle, statBannerSubtitle, stats, departments } = content;

    return (
        <PageMasthead
            path={`Faculty / ${badgeText}`}
            title={
                <>
                    {headlinePrefix} <span className="text-[#F87B1B]">{headlineHighlight}</span>
                </>
            }
            lede={description}
            index={[
                { label: "Academic leadership", href: "#leadership" },
                { label: "Subject councils", href: "#faculty" },
                { label: "Faculty standard", href: "#pedagogy" },
                { label: "Book a diagnostic", href: "#counselling" },
            ]}
        >
            <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4 border-t border-slate-300 pt-5">
                {[
                    { t: statCardTitle, s: statCardSubtitle },
                    { t: statBannerTitle, s: statBannerSubtitle },
                ].map((x) => (
                    <div key={x.t}>
                        <dt className="text-xl font-black text-[#11224E]">{x.t}</dt>
                        <dd className="text-xs text-slate-500">{x.s}</dd>
                    </div>
                ))}
            </dl>
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{departments.slice(1).join("  /  ")}</p>
            <div className="mt-10">
                <StatRows stats={stats} tone="light" />
            </div>
        </PageMasthead>
    );
}
