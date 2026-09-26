"use client";

import { useState } from "react";
import { StarIcon } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Avatar } from "@/components/ui/Avatar";
import { useTestimonials } from "@/hooks/useSiteContent";
import type { TestimonialRow } from "@/lib/siteContent";

const DEFAULT_TESTIMONIALS: TestimonialRow[] = [
    {
        id: "default-rohan",
        quote: "In other institutes with 150 students in a hall, you can't ask a question without feeling lost. At SRCC, my Accounts teacher knew my ledger-posting mistake before I'd even finished my weekly test.",
        name: "Rohan Sharma",
        role: "Achiever XII, Class of 2025",
        rating: 5,
        sortOrder: 0,
        isVisible: true,
    },
    {
        id: "default-ananya",
        quote: "The auto-recording alone saved hours every week - I used to email for notes after missing a class. Now I just log in and watch it myself, chapter markers and all.",
        name: "Ananya Deshmukh",
        role: "Pace XII, Class of 2025",
        rating: 5,
        sortOrder: 1,
        isVisible: true,
    },
    {
        id: "default-meera",
        quote: "Fee collection used to mean chasing parents on WhatsApp every month. Now it's one ledger per cohort and the dashboard tells us exactly who's paid.",
        name: "Meera Krishnan",
        role: "Director, Achiever Commerce Academy",
        rating: 5,
        sortOrder: 2,
        isVisible: true,
    },
];

export default function TestimonialSection() {
    const testimonials = useTestimonials(DEFAULT_TESTIMONIALS);
    const [active, setActive] = useState(0);
    if (testimonials.length === 0) return null;
    const currentIndex = Math.min(active, testimonials.length - 1);
    const current = testimonials[currentIndex];

    return (
        <SectionFrame
            id="testimonials"
            index="04"
            label="Results"
            title="In their words"
            intro="Feedback from the students and administrators who use SRCC's platform every week."
        >
            <div className="grid gap-8 md:grid-cols-12 md:gap-10">
                <div role="tablist" aria-label="Testimonials" className="md:col-span-4 border-t border-slate-300">
                    {testimonials.map((t, i) => {
                        const selected = currentIndex === i;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => setActive(i)}
                                className={`w-full text-left flex items-center gap-3 border-b border-slate-300 py-4 transition-colors ${
                                    selected ? "text-[#11224E]" : "text-slate-500 hover:text-[#11224E]"
                                }`}
                            >
                                <Avatar name={t.name} size={36} />
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-bold">{t.name}</span>
                                    <span className="block truncate text-xs">{t.role}</span>
                                </span>
                                {selected && <span aria-hidden className="ml-auto h-2 w-2 shrink-0 rounded-full bg-[#F87B1B]" />}
                            </button>
                        );
                    })}
                </div>

                <figure role="tabpanel" className="md:col-span-8 rounded-lg bg-[#11224E] p-7 md:p-10 text-white">
                    <div className="flex items-center gap-1 text-amber-500" aria-label={`${current.rating} out of 5`}>
                        {Array.from({ length: current.rating }).map((_, i) => (
                            <StarIcon key={i} className="w-4 h-4" />
                        ))}
                    </div>
                    <blockquote className="mt-6 text-xl md:text-2xl font-medium leading-snug text-slate-50">
                        &ldquo;{current.quote}&rdquo;
                    </blockquote>
                    <figcaption className="mt-8 border-t border-white/15 pt-5 text-sm">
                        <span className="font-bold">{current.name}</span>
                        <span className="text-slate-300"> &middot; {current.role}</span>
                    </figcaption>
                </figure>
            </div>
        </SectionFrame>
    );
}
