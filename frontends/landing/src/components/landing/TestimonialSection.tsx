"use client";

import { StarIcon } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import {
    Carousel,
    CarouselContent,
    CarouselItem,
    CarouselPrevious,
    CarouselNext,
} from "@/components/tailgrids/core/carousel";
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
    return (
        <div id="testimonials" className="bg-[#0A1836] py-16 md:py-24 scroll-mt-20">
            <Container>
                <SectionHeading
                    tone="dark"
                    eyebrow="Hall of results"
                    title="Hear from students and institute partners"
                    subtitle="Real feedback from the students and administrators who use SRCC's platform every week."
                />
                <Carousel opts={{ align: "start", loop: testimonials.length > 1 }} className="px-1 md:px-12">
                    <CarouselContent>
                        {testimonials.map((t) => (
                            <CarouselItem key={t.id} className="basis-full sm:basis-1/2 lg:basis-1/3">
                                <Card padding="lg" className="!bg-[#11224E] !border-white/15 flex flex-col justify-between h-full">
                                    <div>
                                        <div className="flex items-center gap-1 text-amber-400 mb-4">
                                            {Array.from({ length: t.rating }).map((_, i) => (
                                                <StarIcon key={i} className="w-4 h-4" />
                                            ))}
                                        </div>
                                        <p className="text-sm text-slate-200 leading-relaxed italic">&ldquo;{t.quote}&rdquo;</p>
                                    </div>
                                    <div className="mt-6 pt-6 border-t border-white/10 flex items-center gap-3">
                                        <Avatar name={t.name} size={40} />
                                        <div>
                                            <p className="text-sm font-bold text-white">{t.name}</p>
                                            <p className="text-xs text-slate-400">{t.role}</p>
                                        </div>
                                    </div>
                                </Card>
                            </CarouselItem>
                        ))}
                    </CarouselContent>
                    {testimonials.length > 1 && (
                        <>
                            <CarouselPrevious className="!bg-white/10 !border-white/20 !text-white hover:!bg-white/20 -left-2 md:-left-10" />
                            <CarouselNext className="!bg-white/10 !border-white/20 !text-white hover:!bg-white/20 -right-2 md:-right-10" />
                        </>
                    )}
                </Carousel>
            </Container>
        </div>
    );
}
