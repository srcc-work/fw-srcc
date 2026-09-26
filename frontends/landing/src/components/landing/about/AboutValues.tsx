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
import { SectionFrame } from "@/components/ui/SectionFrame";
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
        <SectionFrame
            id="values"
            index="04"
            label="Code"
            title="Six principles we do not bend"
            intro="Non-negotiable rules built into faculty schedules, class delivery and the diagnostics platform itself."
        >
            <ol className="grid gap-x-12 sm:grid-cols-2">
                {values.map((v, i) => {
                    const Icon = ICON_MAP[v.icon] ?? UserMultiple1;
                    return (
                        <li key={v.id} className="border-t border-[#11224E] py-7">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                                <Icon className="w-5 h-5 text-[#11224E]" />
                            </div>
                            <h3 className="mt-4 text-lg font-black leading-snug text-[#11224E]">{v.title}</h3>
                            <p className="mt-2 text-sm leading-relaxed text-slate-600">{v.description}</p>
                        </li>
                    );
                })}
            </ol>
        </SectionFrame>
    );
}
