"use client";

import type { ComponentType, SVGProps } from "react";
import Image, { type StaticImageData } from "next/image";
import { CheckCircle1, BarChart2, OpenBook } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { useLandingSection } from "@/hooks/useSiteContent";
import Campus from "@public/about/campus-collage.jpg";

interface SideCard {
    iconKey: string;
    title: string;
    body: string;
    footer: string;
}

interface CampusLifeContent {
    eyebrow: string;
    title: string;
    subtitle: string;
    imageKey: string;
    imageAlt: string;
    imageBadge: string;
    mainCardTitle: string;
    mainCardBody: string;
    highlights: string[];
    sideCards: SideCard[];
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    BarChart2,
    OpenBook,
};

const PHOTO_MAP: Record<string, StaticImageData> = {
    "campus-collage": Campus,
};

const DEFAULT_CAMPUS_LIFE: CampusLifeContent = {
    eyebrow: "Campus life & rigour",
    title: "What to expect on your campus walkthrough",
    subtitle: "Personal meetings with subject chairs, silent study cubicles and a look at a live class in session.",
    imageKey: "campus-collage",
    imageAlt: "Students collaborating over Commerce case studies",
    imageBadge: "Collaborative problem solving",
    mainCardTitle: "Faculty mentorship & peer roundtables",
    mainCardBody:
        "Visiting parents and aspirants can observe live doubt-clearing sessions where students work in groups of 6-8 under the direct guidance of a subject chair.",
    highlights: ["1:15 faculty ratio", "Daily micro-tests", "Air-conditioned cubicles"],
    sideCards: [
        {
            iconKey: "BarChart2",
            title: "Test-series & analysis lab",
            body: "See the topic-tagged weak-point matrix live - the same dashboard your child would use after every test series attempt.",
            footer: "Available for parent walkthrough every weekday",
        },
        {
            iconKey: "OpenBook",
            title: "Study library & discussion hubs",
            body: "Silent research cubicles and seminar rooms, open until 8 PM for students working through case-study discussions with faculty on duty.",
            footer: "Located on the same floor as the main lecture theatres",
        },
    ],
};

export function ContactCampusLife() {
    const content = useLandingSection("contact", "campus-life", DEFAULT_CAMPUS_LIFE);
    if (!content) return null;
    const image = PHOTO_MAP[content.imageKey] ?? Campus;
    const [sideA, sideB] = content.sideCards;
    const IconA = ICON_MAP[sideA.iconKey] ?? BarChart2;
    const IconB = ICON_MAP[sideB.iconKey] ?? OpenBook;
    return (
        <Section tone="surface" id="campus-life">
            <SectionHeading
                eyebrow={content.eyebrow}
                title={content.title}
                subtitle={content.subtitle}
            />
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                <Card padding="none" className="md:col-span-7 overflow-hidden flex flex-col">
                    <div className="relative h-64 sm:h-72 w-full">
                        <Image src={image} alt={content.imageAlt} fill className="object-cover" />
                        <Badge variant="navy" className="absolute top-3 left-3 !bg-[#11224E] !text-white !border-none">
                            {content.imageBadge}
                        </Badge>
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between">
                        <div>
                            <h3 className="font-bold text-xl text-[#11224E] mb-2">{content.mainCardTitle}</h3>
                            <p className="text-slate-600 text-sm leading-relaxed">
                                {content.mainCardBody}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#11224E] mt-4 pt-4 border-t border-slate-100">
                            {content.highlights.map((h) => (
                                <span key={h} className="flex items-center gap-1 text-emerald-600">
                                    <CheckCircle1 className="w-4 h-4" /> {h}
                                </span>
                            ))}
                        </div>
                    </div>
                </Card>

                <div className="md:col-span-5 flex flex-col gap-6">
                    <Card padding="lg" className="!bg-[#11224E] !border-transparent flex-1 flex flex-col justify-between">
                        <div>
                            <div className="w-10 h-10 rounded-lg bg-[#F87B1B] text-white flex items-center justify-center mb-3">
                                <IconA className="w-5 h-5" />
                            </div>
                            <h3 className="font-bold text-lg text-white mb-1.5">{sideA.title}</h3>
                            <p className="text-xs text-slate-300 leading-relaxed">
                                {sideA.body}
                            </p>
                        </div>
                        <p className="text-[11px] text-[#F87B1B] font-semibold pt-3 border-t border-white/10 mt-4">
                            {sideA.footer}
                        </p>
                    </Card>
                    <Card padding="lg" className="flex-1 flex flex-col justify-between">
                        <div>
                            <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center mb-3">
                                <IconB className="w-5 h-5" />
                            </div>
                            <h3 className="font-bold text-lg text-[#11224E] mb-1.5">{sideB.title}</h3>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                {sideB.body}
                            </p>
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold pt-3 border-t border-slate-100 mt-4">
                            {sideB.footer}
                        </p>
                    </Card>
                </div>
            </div>
        </Section>
    );
}
