"use client";

import { Container } from "@/components/ui/Container";
import { DividedStats } from "@/components/ui/DividedStats";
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
        <div className="bg-[#11224E] py-10 border-y border-[#0A1836]">
            <Container>
                <DividedStats stats={stats} />
            </Container>
        </div>
    );
}
