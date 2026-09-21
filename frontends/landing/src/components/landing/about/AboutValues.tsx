"use client";

import type { ComponentType, SVGProps } from "react";
import {
    UserMultiple1,
    Hat1,
    ClockThree,
    Table2,
    BarChartSquare,
    Heart,
} from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { IconTile } from "@/components/ui/IconTile";
import { useAboutValues } from "@/hooks/useSiteContent";
import type { AboutValueRow } from "@/lib/siteContent";

type Tone = "orange" | "navy" | "emerald" | "amber" | "rose" | "violet";

// `aboutValues.icon` has no DB tone column - tone is derived from the fixed
// icon key via this allowlist, same "resolved through frontend map" pattern
// documented in schema.ts.
const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    UserMultiple1,
    Hat1,
    ClockThree,
    Table2,
    BarChartSquare,
    Heart,
};

const TONE_MAP: Record<string, Tone> = {
    UserMultiple1: "navy",
    Hat1: "orange",
    ClockThree: "navy",
    Table2: "orange",
    BarChartSquare: "emerald",
    Heart: "rose",
};

const DEFAULT_VALUES: AboutValueRow[] = [
    {
        id: "default-cohorts",
        icon: "UserMultiple1",
        title: "Uncompromising small cohorts",
        description: "A strict 40-student cap per batch. Every faculty chair knows every student's name, test variance and weak topics.",
        sortOrder: 0,
        isVisible: true,
    },
    {
        id: "default-faculty",
        icon: "Hat1",
        title: "Named faculty, every class",
        description: "Subject chairs deliver the core lectures themselves. We don't hand off foundational teaching to rotating assistants.",
        sortOrder: 1,
        isVisible: true,
    },
    {
        id: "default-doubt",
        icon: "ClockThree",
        title: "Same-day doubt resolution",
        description: "Doubt tickets are tracked New to Resolved inside the platform, with a same-day answer target, not a weekly office hour.",
        sortOrder: 2,
        isVisible: true,
    },
    {
        id: "default-first-principles",
        icon: "Table2",
        title: "First-principles Commerce",
        description: "Ledgers, case studies and real filings - not memorised formats. Students learn to reason through a problem, not recall a template.",
        sortOrder: 3,
        isVisible: true,
    },
    {
        id: "default-diagnostics",
        icon: "BarChartSquare",
        title: "Topic-level diagnostics",
        description: "Every test series is topic-tagged, so a weak-point heatmap is available after every attempt, not just a final score.",
        sortOrder: 4,
        isVisible: true,
    },
    {
        id: "default-dignity",
        icon: "Heart",
        title: "Academic dignity",
        description: "No public shaming, no forced comparison boards. Feedback is direct, private and constructive.",
        sortOrder: 5,
        isVisible: true,
    },
];

export function AboutValues() {
    const values = useAboutValues(DEFAULT_VALUES);
    return (
        <Section tone="white" id="values">
            <SectionHeading
                eyebrow="The institutional code"
                title="Six uncompromising core values"
                subtitle="Non-negotiable principles built into faculty schedules, class delivery and the diagnostics platform itself."
            />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {values.map((v) => (
                    <Card key={v.id} padding="lg" hover>
                        <IconTile icon={ICON_MAP[v.icon] ?? UserMultiple1} tone={TONE_MAP[v.icon] ?? "navy"} />
                        <h3 className="font-bold text-lg text-[#11224E] mt-5 mb-2">{v.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{v.description}</p>
                    </Card>
                ))}
            </div>
        </Section>
    );
}
