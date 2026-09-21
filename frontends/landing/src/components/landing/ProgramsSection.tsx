"use client";

import { Check, ArrowRight } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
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
        <Section tone="surface" id="programs">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 md:mb-16">
                <div className="max-w-2xl">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#F87B1B] mb-3">Admissions 2026&ndash;27</p>
                    <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#11224E]">Curated cohorts for serious aspirants</h2>
                    <p className="mt-4 text-base md:text-lg text-slate-500">
                        Every student is enrolled into one cohort by admin - one fixed roster, one fee covering all
                        subjects in that track. No pick-and-choose subject billing.
                    </p>
                </div>
                <Button href="/contact" variant="outline" icon={<ArrowRight />}>
                    Compare all batches
                </Button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {programs.map((program) => (
                    <Card
                        key={program.name}
                        padding="lg"
                        className={program.featured ? "ring-2 ring-[#F87B1B]/50 relative flex flex-col justify-between" : "relative flex flex-col justify-between"}
                    >
                        {program.featured && (
                            <Badge variant="orange" className="absolute -top-3 left-6">
                                Flagship batch
                            </Badge>
                        )}
                        <div>
                            <Badge variant={program.featured ? "orange" : "navy"} className="mb-4">
                                {program.tag}
                            </Badge>
                            <h3 className="text-xl font-extrabold text-[#11224E]">{program.name}</h3>
                            <p className="mt-2.5 text-sm text-slate-500 leading-relaxed">{program.description}</p>

                            <ul className="mt-5 space-y-2 border-t border-slate-200 pt-5">
                                {program.subjects.map((s) => (
                                    <li key={s} className="flex items-center gap-2.5 text-sm text-slate-700">
                                        <Check className="w-4 h-4 text-[#F87B1B] shrink-0" />
                                        <span>{s}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <Button
                            href="/register"
                            variant={program.featured ? "primary" : "outline"}
                            className="mt-8 w-full"
                            icon={<ArrowRight />}
                        >
                            Enroll in {program.name}
                        </Button>
                    </Card>
                ))}
            </div>
        </Section>
    );
}
