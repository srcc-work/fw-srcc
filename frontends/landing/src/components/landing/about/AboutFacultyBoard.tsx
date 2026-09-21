"use client";

import Image from "next/image";
import { Section } from "@/components/ui/Container";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { LinkRow } from "@/components/ui/LinkRow";
import { useLandingSection } from "@/hooks/useSiteContent";

type Variant = "orange" | "navy";

interface Chair {
    name: string;
    subject: string;
    variant: Variant;
    credentials: string;
    bio: string;
    photo: string | null;
}

const DEFAULT_CHAIRS: Chair[] = [
    {
        name: "Prof. Arvind Sinha",
        subject: "Accounts Chair",
        variant: "orange" as const,
        credentials: "Founding Director • 27 yrs experience",
        bio: "Authority on financial statement analysis and partnership accounts. Authored SRCC's internal Accounts workbook series.",
        photo: "/about/faculty-founder.jpg",
    },
    {
        name: "Sanjay Bhatt",
        subject: "Business Studies Chair",
        variant: "navy" as const,
        credentials: "MBA, XLRI • 18 yrs experience",
        bio: "Specialist in principles of management and business finance case studies drawn from live market filings.",
        photo: "/about/faculty-male-1.jpg",
    },
    {
        name: "Neha Kapoor",
        subject: "Economics Chair",
        variant: "orange" as const,
        credentials: "M.A. Economics, DSE • 14 yrs experience",
        bio: "Focus on Indian economic development and applied statistics, with a strong record in numerical-answer accuracy.",
        photo: null,
    },
    {
        name: "Vikram Oberoi",
        subject: "Applied Maths Chair",
        variant: "navy" as const,
        credentials: "M.Sc. Mathematics • 12 yrs experience",
        bio: "Builds problem sets from first principles - calculus, probability and linear programming for Commerce students.",
        photo: null,
    },
];

export function AboutFacultyBoard() {
    const chairs = useLandingSection("about", "faculty-board", DEFAULT_CHAIRS);
    if (!chairs) return null;
    return (
        <Section tone="white" id="faculty-board">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 md:mb-14 gap-4">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#F87B1B] mb-3">The master mentors</p>
                    <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#11224E]">The academic board of subject chairs</h2>
                    <p className="mt-3 text-base text-slate-500 max-w-2xl">
                        Every subject has one named chair accountable for it - not a rotating pool of assistants.
                    </p>
                </div>
                <a href="/team" className="shrink-0">
                    <LinkRow label="Meet the full faculty council" tone="orange" />
                </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {chairs.map((c) => (
                    <Card key={c.name} padding="lg" className="text-center flex flex-col items-center">
                        {c.photo ? (
                            <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-[#11224E]/20 mb-4">
                                <Image src={c.photo} alt={c.name} fill className="object-cover" />
                            </div>
                        ) : (
                            <div className="mb-4">
                                <Avatar name={c.name} size={80} />
                            </div>
                        )}
                        <Badge variant={c.variant} className="mb-2">{c.subject}</Badge>
                        <h3 className="font-bold text-base text-[#11224E]">{c.name}</h3>
                        <p className="text-xs text-slate-500 font-medium mb-3">{c.credentials}</p>
                        <p className="text-xs text-slate-600 leading-relaxed">{c.bio}</p>
                    </Card>
                ))}
            </div>
        </Section>
    );
}
