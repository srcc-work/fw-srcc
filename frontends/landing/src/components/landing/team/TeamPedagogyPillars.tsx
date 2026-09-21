"use client";

import type { ComponentType, SVGProps } from "react";
import { UserCircle1, Message1, OpenBook, CheckCircle1 } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { IconTile } from "@/components/ui/IconTile";
import { useLandingSection, useAboutCommitments } from "@/hooks/useSiteContent";

type Tone = "orange" | "navy" | "emerald" | "amber" | "rose" | "violet";

interface Pillar {
    iconKey: string;
    tone: Tone;
    title: string;
    body: string;
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    UserCircle1,
    Message1,
    OpenBook,
};

const DEFAULT_PILLARS: Pillar[] = [
    {
        iconKey: "UserCircle1",
        tone: "navy",
        title: "Permanent faculty, zero guest lecturers",
        body: "Every chair is under a multi-year institutional commitment. They don't lecture and vanish - office hours are scheduled every weekday for doubt sessions.",
    },
    {
        iconKey: "Message1",
        tone: "orange",
        title: "Same-day doubt mentorship desk",
        body: "Doubt-clearing isn't delegated to junior assistants. Subject chairs personally work the queue during a daily window to resolve step-level misconceptions.",
    },
    {
        iconKey: "OpenBook",
        tone: "navy",
        title: "In-house authored test series",
        body: "No recycled question banks. Every test series is freshly written each quarter by the faculty council against the current board exam format.",
    },
];

// These 3 footer commitments feed the shared aboutCommitments table (matched
// by index against the pillars above) - the only flat text-list in the app
// that fits that table's (text, sortOrder, isVisible) shape.
const DEFAULT_COMMITMENTS = [
    { id: "default-cap", text: "Fixed 40-student maximum per batch" },
    { id: "default-doubts", text: "Zero unresolved doubts before end of day" },
    { id: "default-questions", text: "100% original, topic-tagged questions" },
];

export function TeamPedagogyPillars() {
    const pillars = useLandingSection("team", "pedagogy-pillars", DEFAULT_PILLARS);
    const commitments = useAboutCommitments(DEFAULT_COMMITMENTS);
    if (!pillars) return null;
    return (
        <Section tone="white" id="pedagogy">
            <SectionHeading
                eyebrow="Why we outperform"
                title="The SRCC faculty standard"
                subtitle="We dismantled the rotating-assistant playbook so no student is lost in a 200-seat auditorium."
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {pillars.map((p, i) => (
                    <Card key={p.title} padding="lg" className="flex flex-col justify-between">
                        <div>
                            <IconTile icon={ICON_MAP[p.iconKey] ?? UserCircle1} tone={p.tone} size="lg" />
                            <h3 className="text-xl font-extrabold text-[#11224E] mt-5 leading-snug">{p.title}</h3>
                            <p className="mt-3 text-sm text-slate-600 leading-relaxed">{p.body}</p>
                        </div>
                        <div className="mt-6 pt-4 border-t border-slate-200 flex items-center gap-2 text-xs font-semibold text-[#11224E]">
                            <CheckCircle1 className="w-4 h-4 text-[#F87B1B] shrink-0" />
                            <span>{commitments[i]?.text ?? ""}</span>
                        </div>
                    </Card>
                ))}
            </div>
        </Section>
    );
}
