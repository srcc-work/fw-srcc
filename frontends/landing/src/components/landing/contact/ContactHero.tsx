"use client";

import type { ComponentType, SVGProps } from "react";
import { ClockThree, Buildings11, Hat1, Shield1Check } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Chip {
    iconKey: string;
    tone: string;
    label: string;
    value: string;
}

interface ContactHeroContent {
    badgeText: string;
    title: string;
    description: string;
    chips: Chip[];
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    ClockThree,
    Buildings11,
    Hat1,
    Shield1Check,
};

const DEFAULT_CONTACT_HERO: ContactHeroContent = {
    badgeText: "Academic consultation & enquiry desk",
    title: "Get in touch with our academic council",
    description:
        "Whether you need a diagnostic assessment before enrolling, a walkthrough of the Achiever or Pace track, or just want to see a live class in session - our admissions team is here to help.",
    chips: [
        { iconKey: "ClockThree", tone: "bg-emerald-600 text-white", label: "Response SLA", value: "< 2 hours" },
        { iconKey: "Buildings11", tone: "bg-[#11224E] text-white", label: "Campus", value: "Delhi, single hub" },
        { iconKey: "Hat1", tone: "bg-amber-600 text-white", label: "Faculty advisory", value: "Named subject chairs" },
        { iconKey: "Shield1Check", tone: "bg-[#F87B1B] text-white", label: "Ethics guarantee", value: "Zero aggressive sales" },
    ],
};

export function ContactHero() {
    const content = useLandingSection("contact", "hero", DEFAULT_CONTACT_HERO);
    if (!content) return null;
    return (
        <section id="overview" className="bg-white border-b border-slate-200 pt-12 pb-14 scroll-mt-20">
            <Container>
                <Badge variant="orange" className="mb-4">{content.badgeText}</Badge>
                <h1 className="font-extrabold text-3xl sm:text-4xl lg:text-5xl text-[#11224E] tracking-tight max-w-3xl leading-[1.15] mb-4">
                    {content.title}
                </h1>
                <p className="text-slate-600 text-base sm:text-lg max-w-3xl leading-relaxed mb-8">
                    {content.description}
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    {content.chips.map((c) => {
                        const Icon = ICON_MAP[c.iconKey] ?? Shield1Check;
                        return (
                        <div key={c.label} className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${c.tone}`}>
                                <Icon className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-[11px] font-semibold uppercase text-slate-500">{c.label}</p>
                                <p className="text-sm font-bold text-[#11224E]">{c.value}</p>
                            </div>
                        </div>
                        );
                    })}
                </div>
            </Container>
        </section>
    );
}
