"use client";

import { SectionFrame } from "@/components/ui/SectionFrame";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Milestone {
    year: string;
    dot: string;
    tag: string;
    title: string;
    body: string;
}

const DEFAULT_MILESTONES: Milestone[] = [
    {
        year: "1998",
        dot: "bg-[#F87B1B]",
        tag: "The founding cohort",
        title: "SRCC opens with 22 students",
        body: "Prof. Arvind Sinha opens SRCC with a single Accounts batch of 22 students in a rented Delhi classroom - small enough that every student was known by name from day one.",
    },
    {
        year: "2006",
        dot: "bg-[#11224E]",
        tag: "Faculty board formed",
        title: "Named subject chairs for every Commerce discipline",
        body: "Business Studies, Economics and Applied Maths each get a dedicated subject chair, replacing the single-teacher model with a real faculty board.",
    },
    {
        year: "2014",
        dot: "bg-[#F87B1B]",
        tag: "The 40-student cap",
        title: "Institute-wide cohort ceiling locked in",
        body: "As competitors scaled to 200-seat auditoriums, SRCC's academic council passed a permanent cap: no cohort would ever exceed 40 enrolled students.",
    },
    {
        year: "2020",
        dot: "bg-[#11224E]",
        tag: "Digital infrastructure",
        title: "Every class moves to live, recorded delivery",
        body: "Live classrooms with shared whiteboards, automatic recording and topic-tagged test series replace the old paper-only test cycle.",
    },
    {
        year: "2024 & beyond",
        dot: "bg-emerald-600",
        tag: "Current benchmark",
        title: "96% test-series completion across Achiever & Pace",
        body: "Today's Achiever and Pace batches run on one platform end to end - enrollment, attendance, fees, recordings and certificates, all in one dashboard.",
    },
];

export function AboutTimeline() {
    const milestones = useLandingSection("about", "timeline", DEFAULT_MILESTONES);
    if (!milestones) return null;
    return (
        <SectionFrame
            id="timeline"
            index="02"
            label="History"
            title="From one Delhi classroom to a full live-teaching platform"
            intro="Deliberate, slow growth - no mass expansion, no dilution of the faculty-to-student ratio."
            tone="surface"
        >
            <ol className="border-t border-[#11224E]">
                {milestones.map((m) => (
                    <li key={m.year} className="grid gap-x-8 gap-y-2 border-b border-slate-300 py-7 sm:grid-cols-[9rem_1fr]">
                        <p className="text-3xl font-black tracking-tight tabular-nums text-[#F87B1B]">{m.year}</p>
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">{m.tag}</p>
                            <h3 className="mt-1 text-lg font-black leading-snug text-[#11224E]">{m.title}</h3>
                            <p className="mt-2 text-sm leading-relaxed text-slate-600">{m.body}</p>
                        </div>
                    </li>
                ))}
            </ol>
        </SectionFrame>
    );
}
