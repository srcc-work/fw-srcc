"use client";

import type { ComponentType, SVGProps } from "react";
import Image, { type StaticImageData } from "next/image";
import { BarChart2, OpenBook } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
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
    return (
        <SectionFrame id="campus-life" index="03" label="Campus" title={content.title} intro={content.subtitle} tone="surface" layout="stacked">
            <div className="grid gap-10 lg:grid-cols-12">
                <figure className="lg:col-span-7">
                    <div className="relative h-64 sm:h-80 overflow-hidden rounded-md bg-slate-200">
                        <Image src={image} alt={content.imageAlt} fill sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover" />
                    </div>
                    <figcaption className="mt-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{content.imageBadge}</figcaption>
                    <h3 className="mt-5 text-xl font-black text-[#11224E]">{content.mainCardTitle}</h3>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">{content.mainCardBody}</p>
                    <p className="mt-4 text-xs font-bold text-[#11224E]">{content.highlights.join("  /  ")}</p>
                </figure>
                <ol className="lg:col-span-5 border-t border-[#11224E] self-start">
                    {content.sideCards.map((c, i) => {
                        const Icon = ICON_MAP[c.iconKey] ?? BarChart2;
                        return (
                            <li key={c.title} className="border-b border-slate-300 py-6">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                                    <Icon className="w-5 h-5 text-[#11224E]" />
                                </div>
                                <h3 className="mt-3 text-base font-black text-[#11224E]">{c.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-600">{c.body}</p>
                                <p className="mt-3 text-xs font-semibold text-slate-500">{c.footer}</p>
                            </li>
                        );
                    })}
                </ol>
            </div>
        </SectionFrame>
    );
}
