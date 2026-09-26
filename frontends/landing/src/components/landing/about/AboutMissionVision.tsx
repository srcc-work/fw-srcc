"use client";

import type { ComponentType, SVGProps } from "react";
import { Rocket1, Eye, Shield1Check, StarIcon } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { useLandingSection } from "@/hooks/useSiteContent";

type Tone = "orange" | "navy" | "emerald" | "amber" | "rose" | "violet";

interface Pillar {
    iconKey: string;
    tone: Tone;
    eyebrow: string;
    title: string;
    body: string;
    footerLabel: string;
    footerIconKey: string;
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    Rocket1,
    Eye,
    Shield1Check,
    StarIcon,
};

const DEFAULT_PILLARS: Pillar[] = [
    {
        iconKey: "Rocket1",
        tone: "orange",
        eyebrow: "Charter mandate",
        title: "Our mission",
        body: "Replace rote memorisation with first-principles Commerce reasoning - ledgers, case studies and real market data - so every committed student gets faculty attention an elite institute would give its own top scorers.",
        footerLabel: "Pedagogy of fundamental invariance",
        footerIconKey: "Shield1Check",
    },
    {
        iconKey: "Eye",
        tone: "navy",
        eyebrow: "Long-term vision",
        title: "Our vision",
        body: "Stay India’s most disciplined Commerce coaching institute - where faculty are named mentors, not rotating assistants, and every student’s progress is shaped by real topic-level diagnostics, not a generic monthly report card.",
        footerLabel: "Academic meritocracy without compromise",
        footerIconKey: "StarIcon",
    },
];

export function AboutMissionVision() {
    const pillars = useLandingSection("about", "mission-vision", DEFAULT_PILLARS);
    if (!pillars) return null;
    return (
        <SectionFrame
            id="mission-vision"
            index="01"
            label="Purpose"
            title="Why the institute exists"
            intro="While the coaching landscape pivoted to mass batching, SRCC doubled down on named faculty and individual accountability."
        >
            <div className="border-t border-[#11224E]">
                {pillars.map((p) => {
                    const FooterIcon = ICON_MAP[p.footerIconKey] ?? Shield1Check;
                    const Icon = ICON_MAP[p.iconKey] ?? Rocket1;
                    return (
                        <article key={p.title} className="grid gap-x-10 gap-y-4 border-b border-slate-300 py-9 md:grid-cols-12">
                            <div className="md:col-span-4">
                                <Icon className="w-6 h-6 text-[#F87B1B]" />
                                <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">{p.eyebrow}</p>
                                <h3 className="mt-1 text-2xl font-black tracking-tight text-[#11224E]">{p.title}</h3>
                            </div>
                            <div className="md:col-span-8">
                                <p className="text-base md:text-lg leading-relaxed text-slate-700">{p.body}</p>
                                <p className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-[#11224E]">
                                    <FooterIcon className="w-4 h-4 text-[#F87B1B]" />
                                    {p.footerLabel}
                                </p>
                            </div>
                        </article>
                    );
                })}
            </div>
        </SectionFrame>
    );
}
