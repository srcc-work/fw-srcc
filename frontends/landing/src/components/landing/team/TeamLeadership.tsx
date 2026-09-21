"use client";

import Image from "next/image";
import type { StaticImageData } from "next/image";
import { StarIcon } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { LinkRow } from "@/components/ui/LinkRow";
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
        <Section tone="white" id="leadership">
            <SectionHeading
                eyebrow="Institutional pillars"
                title="Academic leadership & directorate"
                subtitle="Both deans still teach live daily lectures - leadership at SRCC is not a desk job."
            />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {leaders.map((l, i) => {
                    const extra = extras[i] ?? DEFAULT_LEADER_EXTRAS[0];
                    const photo = (l.imageUrl && PHOTO_MAP[l.imageUrl]) ?? Founder;
                    return (
                    <Card key={l.id} padding="lg" className="flex flex-col md:flex-row gap-6">
                        <div className="w-full md:w-5/12 shrink-0">
                            <div className="relative rounded-xl overflow-hidden aspect-[4/5] bg-slate-100 border border-slate-200">
                                <Image src={photo} alt={l.name} fill className="object-cover object-top" />
                                <span className="absolute top-3 left-3 bg-[#11224E]/90 text-white text-[11px] font-bold px-2.5 py-1 rounded-md tracking-wider uppercase">
                                    {extra.tag}
                                </span>
                            </div>
                            <div className="mt-3 flex items-center justify-between px-1">
                                <span className="text-xs font-semibold text-slate-500">Student rating</span>
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#11224E]">
                                    <StarIcon className="w-3.5 h-3.5 text-amber-500" />
                                    {extra.rating}
                                </span>
                            </div>
                        </div>
                        <div className="w-full md:w-7/12 flex flex-col justify-between">
                            <div>
                                <Badge variant="orange">{extra.badge}</Badge>
                                <h3 className="text-xl sm:text-2xl font-extrabold text-[#11224E] mt-2">{l.name}</h3>
                                <p className="text-sm font-semibold text-[#11224E]/70">{l.role}</p>
                                <p className="mt-3 text-sm text-slate-600 leading-relaxed">{l.bio}</p>
                                <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 gap-2 text-xs">
                                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                                        <span className="block text-[10px] uppercase font-bold text-slate-500">Specialization</span>
                                        <span className="font-bold text-[#11224E]">{extra.specialization}</span>
                                    </div>
                                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                                        <span className="block text-[10px] uppercase font-bold text-slate-500">Track record</span>
                                        <span className="font-bold text-[#11224E]">{extra.mentored}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="mt-6">
                                <LinkRow label={extra.link} tone="orange" />
                            </div>
                        </div>
                    </Card>
                    );
                })}
            </div>
        </Section>
    );
}
