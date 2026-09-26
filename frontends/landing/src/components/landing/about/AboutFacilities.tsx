"use client";

import type { ComponentType, SVGProps } from "react";
import Image from "next/image";
import { Video, LaptopPhone, Globe2, Cookies } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Bullet {
    iconKey: string;
    title: string;
    body: string;
}

interface FacilityCard {
    imageSrc: string;
    imageAlt: string;
    title: string;
    body: string;
}

interface FacilitiesContent {
    cards: FacilityCard[];
    bullets: Bullet[];
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    LaptopPhone,
    Video,
    Globe2,
    Cookies,
};

const DEFAULT_FACILITIES: FacilitiesContent = {
    cards: [
        {
            imageSrc: "/about/campus-collage.jpg",
            imageAlt: "SRCC lecture theatre and study carrels",
            title: "Acoustically tuned lecture theatres",
            body: "Tiered ergonomic seating, individual power sockets and dual high-speed capture for every recorded class.",
        },
        {
            imageSrc: "/about/faculty-male-1.jpg",
            imageAlt: "Students collaborating over Commerce case studies",
            title: "Silent study & discussion hubs",
            body: "Dedicated seminar rooms where students debate case studies with on-duty faculty till 8 PM.",
        },
    ],
    bullets: [
        { iconKey: "LaptopPhone", title: "Assigned study cubicles", body: "Private desks guaranteed for every Achiever XII student." },
        { iconKey: "Video", title: "4K smart-boards", body: "Every classroom fitted for high-fidelity live recording." },
        { iconKey: "Globe2", title: "Biometric attendance", body: "Automated entry/exit alerts feed straight into the platform." },
        { iconKey: "Cookies", title: "Nutritional cafe lounge", body: "Hygienic meals planned for sustained focus during long sessions." },
    ],
};

export function AboutFacilities() {
    const content = useLandingSection("about", "facilities", DEFAULT_FACILITIES);
    if (!content) return null;
    const [cardA, cardB] = content.cards;
    return (
        <SectionFrame
            id="facilities"
            index="05"
            label="Campus"
            title="Designed for unbroken focus: our Delhi campus"
            intro="A campus engineered for deep work and zero-distraction preparation."
            tone="surface"
            layout="stacked"
        >
            <div className="grid gap-x-8 gap-y-10 lg:grid-cols-12">
                {[cardA, cardB].map((card, i) => (
                    <figure key={card.title} className={i === 0 ? "lg:col-span-7" : "lg:col-span-5"}>
                        <div className="relative h-64 sm:h-80 overflow-hidden rounded-md bg-slate-200">
                            <Image src={card.imageSrc} alt={card.imageAlt} fill sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
                        </div>
                        <figcaption className="mt-4">
                            <span className="block text-lg font-black text-[#11224E]">{card.title}</span>
                            <span className="mt-1 block text-sm leading-relaxed text-slate-600">{card.body}</span>
                        </figcaption>
                    </figure>
                ))}
            </div>
            <dl className="mt-14 grid gap-x-8 border-t border-[#11224E] sm:grid-cols-2 lg:grid-cols-4">
                {content.bullets.map((b) => {
                    const Icon = ICON_MAP[b.iconKey] ?? LaptopPhone;
                    return (
                        <div key={b.title} className="border-b border-slate-300 py-5 sm:border-b-0">
                            <Icon className="w-5 h-5 text-[#F87B1B]" />
                            <dt className="mt-3 text-sm font-bold text-[#11224E]">{b.title}</dt>
                            <dd className="mt-1 text-xs leading-relaxed text-slate-600">{b.body}</dd>
                        </div>
                    );
                })}
            </dl>
        </SectionFrame>
    );
}
