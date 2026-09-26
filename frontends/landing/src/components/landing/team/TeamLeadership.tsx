"use client";

import Image from "next/image";
import type { StaticImageData } from "next/image";
import { StarIcon } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { useTeamMembers, useLandingSection } from "@/hooks/useSiteContent";
import type { TeamMemberRow } from "@/lib/siteContent";
import Founder from "@public/about/faculty-founder.jpg";
import Dean from "@public/about/faculty-female-1.jpg";

// `teamMembers.imageUrl` stores a photo key, never a Next.js static import -
// resolved back to the real bundled asset through this local map.
const PHOTO_MAP: Record<string, StaticImageData> = {
    "faculty-founder": Founder,
    "faculty-female-1": Dean,
};

interface LeaderExtra {
    tag: string;
    badge: string;
    rating: string;
    specialization: string;
    mentored: string;
    link: string;
}

const DEFAULT_LEADERS: TeamMemberRow[] = [
    {
        id: "default-arvind",
        name: "Prof. Arvind Sinha",
        role: "Founding Director & Accounts Chair",
        bio: "Founded SRCC on one principle: every topic taught is tracked to mastery, not just covered. Authored SRCC's internal Accounts workbook series, still used across every Achiever and Pace batch.",
        imageUrl: "faculty-founder",
        sortOrder: 0,
        isVisible: true,
    },
    {
        id: "default-kavita",
        name: "Dr. Kavita Rao",
        role: "Dean of Academics & Test-Series Architect",
        bio: "Designed SRCC's topic-tagged weak-point matrix, tracking error patterns across every test series. Directly supervises test-series calibration for both Achiever and Pace cohorts.",
        imageUrl: "faculty-female-1",
        sortOrder: 1,
        isVisible: true,
    },
];

// tag/badge/rating/specialization/mentored/link aren't part of teamMembers'
// fixed schema - kept as a parallel landingSections list, zipped by index
// against the teamMembers rows above.
const DEFAULT_LEADER_EXTRAS: LeaderExtra[] = [
    {
        tag: "Founding Director",
        badge: "Senior Faculty, 27 yrs",
        rating: "4.99 / 5.0 (600+ reviews)",
        specialization: "Financial Statements",
        mentored: "600+ AIR-bracket results",
        link: "View syllabus matrix",
    },
    {
        tag: "Academic Dean",
        badge: "Head of Pedagogy",
        rating: "4.98 / 5.0 rating",
        specialization: "Test-Series Design",
        mentored: "500+ students audited",
        link: "Explore weak-point methodology",
    },
];

export function TeamLeadership() {
    const leaders = useTeamMembers(DEFAULT_LEADERS);
    const extras = useLandingSection("team", "leadership-extras", DEFAULT_LEADER_EXTRAS);
    if (!extras) return null;
    return (
        <SectionFrame
            id="leadership"
            index="01"
            label="Leadership"
            title="Academic leadership & directorate"
            intro="Both deans still teach live daily lectures - leadership at SRCC is not a desk job."
        >
            <div className="border-t border-[#11224E]">
                {leaders.map((l, i) => {
                    const extra = extras[i] ?? DEFAULT_LEADER_EXTRAS[0];
                    const photo = (l.imageUrl && PHOTO_MAP[l.imageUrl]) ?? Founder;
                    return (
                        <article key={l.id} className="grid gap-x-8 gap-y-5 border-b border-slate-300 py-9 sm:grid-cols-[9rem_1fr]">
                            <div className="relative aspect-[4/5] w-36 overflow-hidden rounded-md bg-slate-100">
                                <Image src={photo} alt={l.name} fill sizes="144px" className="object-cover object-top" />
                            </div>
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F87B1B]">
                                    {extra.tag} <span className="text-slate-400">/</span> {extra.badge}
                                </p>
                                <h3 className="mt-1 text-2xl font-black tracking-tight text-[#11224E]">{l.name}</h3>
                                <p className="text-sm font-semibold text-slate-500">{l.role}</p>
                                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">{l.bio}</p>
                                <dl className="mt-5 grid max-w-2xl gap-4 border-t border-slate-200 pt-4 text-xs sm:grid-cols-3">
                                    <div>
                                        <dt className="font-bold uppercase tracking-[0.1em] text-slate-500">Specialization</dt>
                                        <dd className="mt-1 font-bold text-[#11224E]">{extra.specialization}</dd>
                                    </div>
                                    <div>
                                        <dt className="font-bold uppercase tracking-[0.1em] text-slate-500">Track record</dt>
                                        <dd className="mt-1 font-bold text-[#11224E]">{extra.mentored}</dd>
                                    </div>
                                    <div>
                                        <dt className="font-bold uppercase tracking-[0.1em] text-slate-500">Rating</dt>
                                        <dd className="mt-1 inline-flex items-center gap-1 font-bold text-[#11224E]">
                                            <StarIcon className="w-3.5 h-3.5 text-amber-500" />
                                            {extra.rating}
                                        </dd>
                                    </div>
                                </dl>
                                <a href="/contact" className="mt-5 inline-block text-sm font-bold text-[#F87B1B] hover:underline">
                                    {extra.link} &rarr;
                                </a>
                            </div>
                        </article>
                    );
                })}
            </div>
        </SectionFrame>
    );
}
