"use client";

import { ArrowRight } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";

interface Program {
    name: string;
    tag: string;
    description: string;
    subjects: string[];
    featured: boolean;
}

const DEFAULT_PROGRAMS: Program[] = [
    {
        name: "Achiever XI",
        tag: "2-year intensive track",
        description: "Foundational rigor for a 2-year run at the top rank bracket, taught from first principles.",
        subjects: ["Accounts", "Business Studies", "Economics", "Applied Maths"],
        featured: false,
    },
    {
        name: "Achiever XII",
        tag: "Flagship track",
        description: "High-velocity board + Commerce foundation acceleration for the final year before results.",
        subjects: ["Accounts", "Business Studies", "Economics", "Applied Maths"],
        featured: true,
    },
    {
        name: "Pace XI",
        tag: "Steady-depth track",
        description: "Core Commerce without Applied Maths, at a steadier pace built for depth over speed.",
        subjects: ["Accounts", "Business Studies", "Economics"],
        featured: false,
    },
    {
        name: "Pace XII",
        tag: "Steady-depth track",
        description: "Final-year Commerce foundation, same steady cadence, exam-ready by result day.",
        subjects: ["Accounts", "Business Studies", "Economics"],
        featured: false,
    },
];

export default function ProgramsSection() {
    const programs = useLandingSection("home", "programs", DEFAULT_PROGRAMS);
    if (!programs) return null;
    return (
        <SectionFrame
            id="programs"
            index="01"
            label="Cohorts"
            title="Four tracks, one fixed roster each"
            intro="Every student is enrolled into one cohort by admin - one roster, one fee covering every subject in that track. No pick-and-choose subject billing."
            aside={
                <Button href="/contact" variant="outline" icon={<ArrowRight />}>
                    Compare all batches
                </Button>
            }
        >
            <ul className="border-t border-[#11224E]">
                {programs.map((program) => (
                    <li key={program.name} className="grid gap-x-8 gap-y-4 border-b border-slate-300 py-7 md:grid-cols-12 md:items-start">
                        <div className="md:col-span-4">
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">{program.tag}</p>
                            <h3 className="mt-1.5 flex flex-wrap items-center gap-3 text-2xl font-black tracking-tight text-[#11224E]">
                                {program.name}
                                {program.featured && <Badge variant="orange">Flagship</Badge>}
                            </h3>
                        </div>
                        <div className="md:col-span-5">
                            <p className="text-sm leading-relaxed text-slate-600">{program.description}</p>
                            <p className="mt-3 text-xs font-semibold text-[#11224E]">{program.subjects.join("  /  ")}</p>
                        </div>
                        <div className="md:col-span-3 md:text-right">
                            <Button
                                href="/register"
                                size="sm"
                                variant={program.featured ? "primary" : "outline"}
                                icon={<ArrowRight />}
                            >
                                Enroll
                            </Button>
                        </div>
                    </li>
                ))}
            </ul>
        </SectionFrame>
    );
}
