"use client";

import type { ComponentType, SVGProps } from "react";
import { Rocket1, Eye, Shield1Check, StarIcon } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { IconTile } from "@/components/ui/IconTile";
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
        <Section tone="white" id="mission-vision">
            <SectionHeading
                eyebrow="The philosophical compass"
                title="Two unwavering pillars of institutional purpose"
                subtitle="While the coaching landscape pivoted to mass batching, SRCC doubled down on named faculty and individual accountability."
            />
            <div className="grid md:grid-cols-2 gap-8">
                {pillars.map((p) => {
                    const FooterIcon = ICON_MAP[p.footerIconKey] ?? Shield1Check;
                    return (
                        <Card key={p.title} padding="lg" hover className="flex flex-col justify-between">
                            <div className="space-y-4">
                                <IconTile icon={ICON_MAP[p.iconKey] ?? Rocket1} tone={p.tone} size="lg" />
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{p.eyebrow}</p>
                                <h3 className="text-2xl font-extrabold text-[#11224E]">{p.title}</h3>
                                <p className="text-slate-600 text-base leading-relaxed">{p.body}</p>
                            </div>
                            <div className="mt-8 pt-6 border-t border-slate-200 flex items-center justify-between text-xs font-semibold text-[#11224E]">
                                <span>{p.footerLabel}</span>
                                <FooterIcon className="w-4 h-4 text-[#F87B1B]" />
                            </div>
                        </Card>
                    );
                })}
            </div>
        </Section>
    );
}
