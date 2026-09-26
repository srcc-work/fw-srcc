"use client";

import { PageMasthead } from "@/components/landing/PageMasthead";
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

const DEFAULT_CONTACT_HERO: ContactHeroContent = {
    badgeText: "Academic consultation & enquiry desk",
    title: "Get in touch with our academic council",
    description:
        "Whether you need a diagnostic assessment before enrolling, a walkthrough of the Achiever or Pace track, or just want to see a live class in session - our admissions team is here to help.",
    chips: [
        { iconKey: "ClockThree", tone: "bg-emerald-600 text-white", label: "Response SLA", value: "< 2 hours" },
        { iconKey: "Buildings11", tone: "bg-[#11224E] text-white", label: "Campus", value: "Delhi, single hub" },
        { iconKey: "Hat1", tone: "bg-amber-500 text-white", label: "Faculty advisory", value: "Named subject chairs" },
        { iconKey: "Shield1Check", tone: "bg-[#F87B1B] text-white", label: "Ethics guarantee", value: "Zero aggressive sales" },
    ],
};

export function ContactHero() {
    const content = useLandingSection("contact", "hero", DEFAULT_CONTACT_HERO);
    if (!content) return null;
    return (
        <PageMasthead
            path={`Contact / ${content.badgeText}`}
            title={content.title}
            lede={content.description}
            index={[
                { label: "Send an enquiry", href: "#form" },
                { label: "Questions", href: "#faq" },
                { label: "Campus walkthrough", href: "#campus-life" },
                { label: "Visit us", href: "#visit" },
            ]}
        >
            <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-5 border-t border-slate-300 pt-5 sm:grid-cols-4">
                {content.chips.map((c) => (
                    <div key={c.label}>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{c.label}</dt>
                        <dd className="mt-1 text-sm font-black text-[#11224E]">{c.value}</dd>
                    </div>
                ))}
            </dl>
        </PageMasthead>
    );
}
