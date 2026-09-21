"use client";

import type { ComponentType, SVGProps } from "react";
import { Hat1, TrendUp2, Shield1Check } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { IconTile } from "@/components/ui/IconTile";
import { LinkRow } from "@/components/ui/LinkRow";
import { useLandingSection } from "@/hooks/useSiteContent";

const LOGIN_URL = process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:3106";

type Tone = "orange" | "navy" | "emerald" | "amber" | "rose" | "violet";

interface Persona {
    iconKey: string;
    tone: Tone;
    title: string;
    description: string;
    bullets: string[];
    link: string;
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    Hat1,
    TrendUp2,
    Shield1Check,
};

const DEFAULT_PERSONAS: Persona[] = [
    {
        iconKey: "Hat1",
        tone: "orange",
        title: "For aspirants",
        description: "An uncompromising academic suite - live lectures, an instant doubt desk, topic-tagged test series and a full recordings library.",
        bullets: [
            "Doubt tickets tracked New to Resolved",
            "Topic-level weak-point heatmap after every test",
            "Full lecture replays with chapter markers",
        ],
        link: "Student portal",
    },
    {
        iconKey: "TrendUp2",
        tone: "navy",
        title: "For faculty",
        description: "Focus purely on teaching - automated roll-call, course-plan pacing trackers and a real per-batch earnings ledger.",
        bullets: [
            "One-click go-live, recording starts automatically",
            "Course-plan topic tracker feeds student view directly",
            "Per-batch earnings, not a flat payout list",
        ],
        link: "Teacher portal",
    },
    {
        iconKey: "Shield1Check",
        tone: "emerald",
        title: "For admins",
        description: "Total centre visibility - enrollment funnel, fee ledger per cohort, certificates, library and broadcast tools in one place.",
        bullets: [
            "Manual-approve enrollment before invite-link issuance",
            "One fee ledger per cohort, collection status at a glance",
            "Mass multi-channel broadcast centre",
        ],
        link: "Admin portal",
    },
];

export default function PersonasSection() {
    const personas = useLandingSection("home", "personas", DEFAULT_PERSONAS);
    if (!personas) return null;
    return (
        <Section tone="white" id="personas">
            <SectionHeading
                eyebrow="One login each"
                title="Built for every seat in the institution"
                subtitle="Students, faculty and admins each get a dashboard shaped around what they actually need to do - not one generic screen for everyone."
            />

            <div className="grid md:grid-cols-3 gap-6">
                {personas.map(({ iconKey, tone, title, description, bullets, link }) => (
                    <Card key={title} padding="lg" className="flex flex-col justify-between">
                        <div className="space-y-4">
                            <IconTile icon={ICON_MAP[iconKey] ?? Shield1Check} tone={tone} size="lg" />
                            <h3 className="font-extrabold text-[#11224E] text-xl">{title}</h3>
                            <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
                            <ul className="space-y-2.5 pt-1 text-xs font-semibold text-slate-700">
                                {bullets.map((b) => (
                                    <li key={b} className="flex items-start gap-2">
                                        <span className="mt-1.5 w-1 h-1 rounded-full bg-[#F87B1B] shrink-0" aria-hidden />
                                        <span>{b}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <a href={LOGIN_URL} className="mt-6 block">
                            <LinkRow label={link} tone="orange" />
                        </a>
                    </Card>
                ))}
            </div>
        </Section>
    );
}
