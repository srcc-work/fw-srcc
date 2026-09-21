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
    { value: "840+", label: "Students enrolled", caption: "Across Achiever & Pace, XI and XII" },
    { value: "32", label: "Faculty across Commerce", caption: "Accounts, BST, Economics, Applied Maths" },
    { value: "96%", label: "Test-series completion", caption: "Topic-tagged weak-point analysis" },
    { value: "1,200+", label: "Recorded classes on file", caption: "Auto-recorded, zero missed lectures" },
];

export default function StatsStrip() {
    const stats = useLandingSection("home", "stats", DEFAULT_STATS);
    if (!stats) return null;
    return (
        <div className="bg-[#11224E] py-10 border-b border-[#0A1836]">
            <Container>
                <DividedStats stats={stats} />
            </Container>
        </div>
    );
}
