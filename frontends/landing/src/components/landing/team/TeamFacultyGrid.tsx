"use client";

import type { ComponentType, SVGProps } from "react";
import Image, { type StaticImageData } from "next/image";
import { Table2, Briefcase4, BarChartSquare } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { LinkRow } from "@/components/ui/LinkRow";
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
        <Section tone="surface" id="faculty">
            <div className="text-center max-w-3xl mx-auto mb-14">
                <p className="text-xs font-bold uppercase tracking-wider text-[#F87B1B] mb-3">{content.eyebrow}</p>
                <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#11224E]">{content.title}</h2>
                <p className="mt-4 text-base text-slate-500">
                    {content.subtitle}
                </p>
            </div>

            {content.wings.map((wing) => {
                const WingIcon = ICON_MAP[wing.iconKey] ?? Table2;
                return (
                <div key={wing.title} className="mb-14 last:mb-0">
                    <div className="flex items-center gap-3 mb-6 pb-3 border-b border-slate-200">
                        <div className="w-9 h-9 rounded-lg bg-[#11224E] flex items-center justify-center text-white shrink-0">
                            <WingIcon className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-[#11224E]">{wing.title}</h3>
                            <p className="text-xs text-slate-500">{wing.subtitle}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {wing.faculty.map((f) => {
                            const photo = f.photoKey ? PHOTO_MAP[f.photoKey] : undefined;
                            return (
                            <Card key={f.name} padding="md" hover className="flex flex-col justify-between">
                                <div>
                                    {photo ? (
                                        <div className="relative rounded-xl overflow-hidden aspect-[4/3] bg-slate-100 mb-4 border border-slate-200">
                                            <Image src={photo} alt={f.name} fill className="object-cover object-top" />
                                            <span className="absolute bottom-2 left-2 bg-[#11224E]/90 text-white text-[10px] font-bold px-2 py-0.5 rounded tracking-wide">
                                                {f.tag}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="rounded-xl aspect-[4/3] bg-[#11224E] mb-4 flex flex-col items-center justify-center text-center text-white p-4 relative">
                                            <Avatar name={f.name} size={48} />
                                            <span className="absolute bottom-2 left-2 bg-[#F87B1B] text-white text-[10px] font-bold px-2 py-0.5 rounded tracking-wide">
                                                {f.tag}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between text-xs mb-1">
                                        <Badge variant="slate">{f.credentials}</Badge>
                                        <span className="font-semibold text-slate-500">{f.experience}</span>
                                    </div>
                                    <h4 className="text-lg font-bold text-[#11224E]">{f.name}</h4>
                                    <p className="text-xs text-[#F87B1B] font-semibold">{f.role}</p>
                                    <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">{f.bio}</p>
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        {f.tags.map((t) => (
                                            <span key={t} className="text-[10px] font-semibold bg-white px-2 py-0.5 rounded text-slate-600 border border-slate-200">
                                                {t}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div className="mt-5 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                                    <span className="text-slate-500">
                                        Mentored: <strong className="text-[#11224E]">{f.mentored}</strong>
                                    </span>
                                    <a href="/contact" className="shrink-0">
                                        <LinkRow label="Attend class" tone="orange" />
                                    </a>
                                </div>
                            </Card>
                            );
                        })}
                    </div>
                </div>
                );
            })}
        </Section>
    );
}
