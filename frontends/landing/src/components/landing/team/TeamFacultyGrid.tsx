"use client";

import type { ComponentType, SVGProps } from "react";
import Image, { type StaticImageData } from "next/image";
import { Table2, Briefcase4, BarChartSquare } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Avatar } from "@/components/ui/Avatar";
import { useLandingSection } from "@/hooks/useSiteContent";
import FacultyMale from "@public/about/faculty-male-1.jpg";

interface Faculty {
    name: string;
    tag: string;
    credentials: string;
    experience: string;
    role: string;
    bio: string;
    tags: string[];
    mentored: string;
    photoKey?: string;
}

interface Wing {
    iconKey: string;
    title: string;
    subtitle: string;
    faculty: Faculty[];
}

interface FacultyGridContent {
    eyebrow: string;
    title: string;
    subtitle: string;
    wings: Wing[];
}

// Wing icon + faculty photo are stored as string keys - React components and
// Next.js static image imports can't live in jsonb - resolved via these maps.
const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    Table2,
    Briefcase4,
    BarChartSquare,
};

const PHOTO_MAP: Record<string, StaticImageData> = {
    "faculty-male-1": FacultyMale,
};

const DEFAULT_WINGS: Wing[] = [
    {
        iconKey: "Table2",
        title: "Accounts Wing",
        subtitle: "Financial statements, partnership accounts & company accounts",
        faculty: [
            {
                name: "Sanjay Bhatt",
                tag: "Accounts Chair",
                credentials: "M.Com, Delhi University",
                experience: "18+ yrs experience",
                role: "Lead - Financial Statement Analysis",
                bio: "Transforms multi-step ledger reconciliation into a repeatable step system. Has coached 40+ students to a perfect Accounts board score.",
                tags: ["Partnership Accounts", "Company Accounts", "Cash Flow"],
                mentored: "1,100+ Students",
                photoKey: "faculty-male-1",
            },
            {
                name: "CA Rohit Malhotra",
                tag: "Auditing Lead",
                credentials: "Chartered Accountant",
                experience: "12+ yrs experience",
                role: "Specialist - Depreciation & Auditing",
                bio: "Brings real audit-floor case studies into the classroom so students see how accounting standards apply outside the textbook.",
                tags: ["Depreciation", "Bank Reconciliation", "Auditing Basics"],
                mentored: "780+ Students",
            },
            {
                name: "Pooja Iyer",
                tag: "Accounts Faculty",
                credentials: "M.Com, Applied Finance",
                experience: "9+ yrs experience",
                role: "Lead - Not-for-Profit & Bills of Exchange",
                bio: "Runs the weekly ledger-posting clinic that catches the small entry errors that cost the most marks in board exams.",
                tags: ["Bills of Exchange", "NPO Accounts", "Rectification"],
                mentored: "620+ Students",
            },
        ],
    },
    {
        iconKey: "Briefcase4",
        title: "Business Studies Wing",
        subtitle: "Principles of management, business finance & marketing",
        faculty: [
            {
                name: "Neha Kapoor",
                tag: "Business Studies Chair",
                credentials: "MBA, XLRI",
                experience: "14+ yrs experience",
                role: "Lead - Principles & Functions of Management",
                bio: "Builds every case study from real, current market filings rather than recycled textbook examples.",
                tags: ["Management Principles", "Business Finance", "Marketing"],
                mentored: "920+ Students",
            },
            {
                name: "Karan Mehta",
                tag: "BST Faculty",
                credentials: "PGDM, IIM Indore",
                experience: "10+ yrs experience",
                role: "Specialist - Planning & Organising",
                bio: "Known for turning dense management-function theory into short, memorable case frameworks.",
                tags: ["Planning", "Staffing", "Directing"],
                mentored: "540+ Students",
            },
            {
                name: "Divya Menon",
                tag: "BST Faculty",
                credentials: "M.Com, Business Admin",
                experience: "8+ yrs experience",
                role: "Lead - Consumer Protection & Marketing Mix",
                bio: "Focuses on numerical-answer accuracy for the marketing-mix and financial-management case questions.",
                tags: ["Marketing Mix", "Consumer Protection", "Case Studies"],
                mentored: "410+ Students",
            },
        ],
    },
    {
        iconKey: "BarChartSquare",
        title: "Economics & Applied Maths Wing",
        subtitle: "Indian economic development, statistics & applied calculus",
        faculty: [
            {
                name: "Vikram Oberoi",
                tag: "Economics Chair",
                credentials: "M.A. Economics, DSE",
                experience: "12+ yrs experience",
                role: "Lead - Indian Economic Development",
                bio: "Specialist in applied statistics with a strong record in numerical-answer accuracy across both micro and macro sections.",
                tags: ["National Income", "Statistics", "Macroeconomics"],
                mentored: "980+ Students",
            },
            {
                name: "Ritu Chawla",
                tag: "Applied Maths Chair",
                credentials: "M.Sc. Mathematics",
                experience: "11+ yrs experience",
                role: "Lead - Calculus & Linear Programming",
                bio: "Builds every problem set from first principles - no shortcut formulas without the derivation behind them.",
                tags: ["Calculus", "Probability", "Linear Programming"],
                mentored: "560+ Students",
            },
            {
                name: "Amit Trivedi",
                tag: "Economics Faculty",
                credentials: "M.A. Economics",
                experience: "7+ yrs experience",
                role: "Specialist - Money & Banking",
                bio: "Runs the weekend numerical-problem clinic, the highest-attended optional session on the Achiever timetable.",
                tags: ["Money & Banking", "Index Numbers", "Correlation"],
                mentored: "310+ Students",
            },
        ],
    },
];

const DEFAULT_FACULTY_GRID: FacultyGridContent = {
    eyebrow: "Permanent faculty chairs",
    title: "Subject councils & faculty",
    subtitle:
        "Every teacher at SRCC runs a daily doubt session and is tracked against the same topic-completion standard as the students they teach.",
    wings: DEFAULT_WINGS,
};

export function TeamFacultyGrid() {
    const content = useLandingSection("team", "faculty-grid", DEFAULT_FACULTY_GRID);
    if (!content) return null;
    return (
        <SectionFrame id="faculty" index="02" label="Councils" title={content.title} intro={content.subtitle} tone="surface" layout="stacked">
            {content.wings.map((wing) => {
                const WingIcon = ICON_MAP[wing.iconKey] ?? Table2;
                return (
                    <div key={wing.title} className="mb-14 last:mb-0 grid gap-x-10 gap-y-4 lg:grid-cols-12">
                        <div className="lg:col-span-3 lg:sticky lg:top-24 self-start">
                            <WingIcon className="w-5 h-5 text-[#F87B1B]" />
                            <h3 className="mt-3 text-lg font-black leading-snug text-[#11224E]">{wing.title}</h3>
                            <p className="mt-1 text-xs text-slate-500">{wing.subtitle}</p>
                        </div>
                        <ul className="lg:col-span-9 border-t border-[#11224E]">
                            {wing.faculty.map((f) => {
                                const photo = f.photoKey ? PHOTO_MAP[f.photoKey] : undefined;
                                return (
                                    <li key={f.name} className="grid grid-cols-[4rem_1fr] gap-x-5 gap-y-2 border-b border-slate-300 py-6 md:grid-cols-[4rem_1fr_11rem]">
                                        {photo ? (
                                            <div className="relative h-16 w-16 overflow-hidden rounded-full bg-slate-100">
                                                <Image src={photo} alt={f.name} fill sizes="64px" className="object-cover object-top" />
                                            </div>
                                        ) : (
                                            <Avatar name={f.name} size={64} />
                                        )}
                                        <div>
                                            <h4 className="text-base font-black text-[#11224E]">{f.name}</h4>
                                            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#F87B1B]">{f.tag}</p>
                                            <p className="mt-0.5 text-xs text-slate-500">{f.credentials} &middot; {f.experience}</p>
                                            <p className="mt-2 text-xs font-semibold text-[#11224E]">{f.role}</p>
                                            <p className="mt-1 text-sm leading-relaxed text-slate-600">{f.bio}</p>
                                            <p className="mt-2 text-[11px] font-semibold text-slate-500">{f.tags.join("  /  ")}</p>
                                        </div>
                                        <div className="col-span-2 flex items-baseline justify-between gap-3 text-xs md:col-span-1 md:block md:text-right">
                                            <p className="text-slate-500">Mentored <strong className="text-[#11224E]">{f.mentored}</strong></p>
                                            <a href="/contact" className="font-bold text-[#F87B1B] hover:underline md:mt-2 md:inline-block">Attend class &rarr;</a>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                );
            })}
        </SectionFrame>
    );
}
