"use client";

import type { ComponentType, SVGProps } from "react";
import { UserCircle1, Message1, OpenBook, CheckCircle1 } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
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
        <SectionFrame
            id="pedagogy"
            index="03"
            label="Standard"
            title="The SRCC faculty standard"
            intro="We dismantled the rotating-assistant playbook so no student is lost in a 200-seat auditorium."
            layout="stacked"
            tone="surface"
        >
            <div className="grid gap-x-10 border-t border-[#11224E] md:grid-cols-3">
                {pillars.map((p, i) => {
                    const Icon = ICON_MAP[p.iconKey] ?? UserCircle1;
                    return (
                        <article key={p.title} className="flex flex-col border-b border-slate-300 py-8 md:border-b-0">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                                <Icon className="w-5 h-5 text-[#11224E]" />
                            </div>
                            <h3 className="mt-4 text-lg font-black leading-snug text-[#11224E]">{p.title}</h3>
                            <p className="mt-3 text-sm leading-relaxed text-slate-600">{p.body}</p>
                            <p className="mt-5 flex items-start gap-2 border-t border-slate-200 pt-4 text-xs font-bold text-[#11224E]">
                                <CheckCircle1 className="w-4 h-4 shrink-0 text-[#F87B1B]" />
                                <span>{commitments[i]?.text ?? ""}</span>
                            </p>
                        </article>
                    );
                })}
            </div>
        </SectionFrame>
    );
}
