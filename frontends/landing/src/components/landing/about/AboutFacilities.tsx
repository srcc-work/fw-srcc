"use client";

import type { ComponentType, SVGProps } from "react";
import Image from "next/image";
import { Video, LaptopPhone, Globe2, Cookies } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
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
        <Section tone="surface" id="facilities">
            <SectionHeading
                align="left"
                eyebrow="Purpose-built sanctuaries"
                title="Designed for unbroken focus: our Delhi campus"
                subtitle="Step inside a campus engineered for deep work and zero-distraction preparation."
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10">
                <Card padding="none" className="lg:col-span-7 overflow-hidden flex flex-col">
                    <div className="relative h-56 sm:h-64 lg:h-72 bg-slate-200">
                        <Image src={cardA.imageSrc} alt={cardA.imageAlt} fill className="object-cover" />
                    </div>
                    <div className="p-6">
                        <h3 className="font-bold text-lg text-[#11224E] mb-1.5">{cardA.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{cardA.body}</p>
                    </div>
                </Card>
                <Card padding="none" className="lg:col-span-5 overflow-hidden flex flex-col">
                    <div className="relative h-56 sm:h-64 lg:h-72 bg-slate-200">
                        <Image src={cardB.imageSrc} alt={cardB.imageAlt} fill className="object-cover" />
                    </div>
                    <div className="p-6">
                        <h3 className="font-bold text-lg text-[#11224E] mb-1.5">{cardB.title}</h3>
                        <p className="text-sm text-slate-600 leading-relaxed">{cardB.body}</p>
                    </div>
                </Card>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {content.bullets.map((b) => {
                    const Icon = ICON_MAP[b.iconKey] ?? LaptopPhone;
                    return (
                        <Card key={b.title} padding="md" className="flex items-start gap-3.5">
                            <Icon className="w-6 h-6 text-[#F87B1B] shrink-0 mt-0.5" />
                            <div>
                                <h4 className="font-bold text-sm text-[#11224E]">{b.title}</h4>
                                <p className="text-xs text-slate-600 mt-0.5">{b.body}</p>
                            </div>
                        </Card>
                    );
                })}
            </div>
        </Section>
    );
}
