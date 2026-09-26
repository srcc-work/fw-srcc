"use client";

import { SectionFrame } from "@/components/ui/SectionFrame";
import { StatRows } from "@/components/ui/StatRows";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Stat {
    value: string;
    label: string;
    caption: string;
}

const DEFAULT_STATS: Stat[] = [
    { value: "27 yrs", label: "Institutional heritage", caption: "Est. 1998, Delhi" },
    { value: "840+", label: "Active students", caption: "Across Achiever & Pace, XI and XII" },
    { value: "32", label: "Named Commerce faculty", caption: "Accounts, BST, Economics, Applied Maths" },
    { value: "96%", label: "Test-series completion", caption: "Topic-tagged weak-point analysis" },
];

export function AboutStatsBanner() {
    const stats = useLandingSection("about", "stats", DEFAULT_STATS);
    if (!stats) return null;
    return (
        <SectionFrame id="record" index="03" label="Record" title="What the institute stands on" tone="navy">
            <StatRows stats={stats} tone="dark" />
        </SectionFrame>
    );
}
