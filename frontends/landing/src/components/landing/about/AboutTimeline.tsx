"use client";

import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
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
        <Section tone="surface" id="timeline">
            <SectionHeading
                align="left"
                eyebrow="Institutional history"
                title="From one Delhi classroom to a full live-teaching platform"
                subtitle="Deliberate, slow growth - no mass expansion, no dilution of the faculty-to-student ratio."
            />
            <div className="relative border-l-2 border-[#11224E]/15 ml-4 sm:ml-6 space-y-8">
                {milestones.map((m) => (
                    <div key={m.year} className="relative pl-8 sm:pl-10">
                        <span className={`absolute -left-[9px] top-1.5 w-4 h-4 rounded-full ring-4 ring-[#F4F6FB] ${m.dot}`} />
                        <Card padding="lg" hover>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <Badge variant="navy">{m.year}</Badge>
                                <span className="text-xs text-slate-500 font-medium">{m.tag}</span>
                            </div>
                            <h3 className="text-xl font-bold text-[#11224E] mb-2">{m.title}</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">{m.body}</p>
                        </Card>
                    </div>
                ))}
            </div>
        </Section>
    );
}
