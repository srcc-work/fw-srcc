"use client";

import { ArrowRight } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Tilt } from "@/components/three/Tilt";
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
            label="Classes"
            title="Four tracks, one fixed roster each"
            intro="Every student is enrolled into one class by admin - one roster, one fee covering every subject in that track. No pick-and-choose subject billing."
            aside={
                <Button href="/courses" variant="outline" icon={<ArrowRight />}>
                    Compare all batches
                </Button>
            }
        >
            <ul className="grid gap-5 sm:grid-cols-2">
                {programs.map((program) => (
                    <li key={program.name}>
                        <Tilt className="raise h-full rounded-2xl" max={5}>
                            <article className={`flex h-full flex-col rounded-2xl border p-6 ${program.featured ? "border-[#11224E] bg-[#11224E] text-white" : "border-slate-200 bg-white text-[#11224E]"}`}>
                                <p className={`text-sm font-semibold ${program.featured ? "text-white/75" : "text-slate-500"}`}>{program.tag}</p>
                                <h3 className="tilt-lift mt-1.5 flex flex-wrap items-center gap-3 text-2xl font-black tracking-tight">
                                    {program.name}
                                    {program.featured && <Badge variant="orange">Flagship</Badge>}
                                </h3>
                                <p className={`mt-3 text-sm leading-relaxed ${program.featured ? "text-white/80" : "text-slate-600"}`}>{program.description}</p>
                                <ul className="mt-4 mb-6 flex flex-1 flex-wrap content-start gap-2">
                                    {program.subjects.map((s) => <li key={s} className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${program.featured ? "border-white/30" : "border-slate-300"}`}>{s}</li>)}
                                </ul>
                                <Button href="/register" size="md" variant={program.featured ? "primary" : "secondary"} icon={<ArrowRight />} className="self-start">Enroll</Button>
                            </article>
                        </Tilt>
                    </li>
                ))}
            </ul>
        </SectionFrame>
    );
}
