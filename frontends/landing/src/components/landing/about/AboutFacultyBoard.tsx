"use client";

import Image from "next/image";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Avatar } from "@/components/ui/Avatar";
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
        <SectionFrame
            id="faculty-board"
            index="06"
            label="Faculty"
            title="The academic board of subject chairs"
            intro="Every subject has one named chair accountable for it - not a rotating pool of assistants."
            aside={
                <a href="/team" className="text-sm font-bold text-[#F87B1B] hover:underline">
                    Meet the full faculty council &rarr;
                </a>
            }
        >
            <ul className="border-t border-[#11224E]">
                {chairs.map((c) => (
                    <li key={c.name} className="grid grid-cols-[3.5rem_1fr] gap-x-5 gap-y-2 border-b border-slate-300 py-6 md:grid-cols-[3.5rem_14rem_1fr]">
                        {c.photo ? (
                            <div className="relative h-14 w-14 overflow-hidden rounded-full bg-slate-100">
                                <Image src={c.photo} alt={c.name} fill sizes="56px" className="object-cover" />
                            </div>
                        ) : (
                            <Avatar name={c.name} size={56} />
                        )}
                        <div>
                            <h3 className="text-base font-black text-[#11224E]">{c.name}</h3>
                            <p className="text-xs font-bold uppercase tracking-[0.1em] text-[#F87B1B]">{c.subject}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{c.credentials}</p>
                        </div>
                        <p className="col-span-2 text-sm leading-relaxed text-slate-600 md:col-span-1">{c.bio}</p>
                    </li>
                ))}
            </ul>
        </SectionFrame>
    );
}
