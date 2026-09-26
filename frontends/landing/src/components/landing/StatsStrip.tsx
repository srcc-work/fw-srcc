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
    { value: "840+", label: "Students enrolled", caption: "Across Achiever & Pace, XI and XII" },
    { value: "32", label: "Faculty across Commerce", caption: "Accounts, BST, Economics, Applied Maths" },
    { value: "96%", label: "Test-series completion", caption: "Topic-tagged weak-point analysis" },
    { value: "1,200+", label: "Recorded classes on file", caption: "Auto-recorded, zero missed lectures" },
];

export default function StatsStrip() {
    const stats = useLandingSection("home", "stats", DEFAULT_STATS);
    if (!stats) return null;
    return (
        <SectionFrame
            id="numbers"
            index="03"
            label="In numbers"
            title="The record so far"
            intro="Figures from the current academic year, across every Achiever and Pace cohort."
            tone="navy"
        >
            <StatRows stats={stats} tone="dark" />
        </SectionFrame>
    );
}
