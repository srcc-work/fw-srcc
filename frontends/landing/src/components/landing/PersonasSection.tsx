"use client";

import type { ComponentType, SVGProps } from "react";
import { useState } from "react";
import { Hat1, TrendUp2, Shield1Check, ArrowRight } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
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
        description: "Total centre visibility - enrollment funnel, fee ledger per class, certificates, library and broadcast tools in one place.",
        bullets: [
            "Manual-approve enrollment before invite-link issuance",
            "One fee ledger per class, collection status at a glance",
            "Mass multi-channel broadcast centre",
        ],
        link: "Admin portal",
    },
];

export default function PersonasSection() {
    const personas = useLandingSection("home", "personas", DEFAULT_PERSONAS);
    const [active, setActive] = useState(0);
    if (!personas || personas.length === 0) return null;
    const currentIndex = Math.min(active, personas.length - 1);
    const current = personas[currentIndex];
    const Icon = ICON_MAP[current.iconKey] ?? Shield1Check;

    return (
        <SectionFrame
            id="personas"
            label="Portals"
            title="One login, three working environments"
            intro="Students, faculty and admins each get a dashboard shaped around what they actually need to do - not one generic screen for everyone."
            tone="surface"
        >
            <div role="tablist" aria-label="Portals" className="flex flex-wrap gap-x-8 gap-y-2 border-b border-slate-300">
                {personas.map((p, i) => {
                    const selected = currentIndex === i;
                    return (
                        <button
                            key={p.title}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setActive(i)}
                            className={`relative -mb-px py-3 text-sm font-bold transition-colors ${
                                selected ? "text-[#11224E]" : "text-slate-500 hover:text-[#11224E]"
                            }`}
                        >
                            {p.title}
                            {selected && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#F87B1B]" />}
                        </button>
                    );
                })}
            </div>

            <div role="tabpanel" className="grid gap-8 py-8 md:grid-cols-12 md:gap-10">
                <div className="md:col-span-6">
                    <span className="depth-tile flex h-14 w-14 items-center justify-center rounded-2xl bg-[#11224E] text-white"><Icon className="h-7 w-7" /></span>
                    <p className="mt-5 text-lg font-bold leading-snug text-[#11224E]">{current.description}</p>
                    <a
                        href={LOGIN_URL}
                        className="mt-7 inline-flex items-center gap-2 press rounded-lg bg-[#11224E] px-5 py-3 text-sm font-bold text-white hover:bg-[#0c1a3d] transition-colors"
                    >
                        {current.link}
                        <ArrowRight className="w-4 h-4" />
                    </a>
                </div>
                <ul className="md:col-span-6 border-t border-slate-300">
                    {current.bullets.map((b, i) => (
                        <li key={b} className="flex items-baseline gap-4 border-b border-slate-300 py-4 text-sm font-medium text-slate-700">
                            <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                            {b}
                        </li>
                    ))}
                </ul>
            </div>
        </SectionFrame>
    );
}
