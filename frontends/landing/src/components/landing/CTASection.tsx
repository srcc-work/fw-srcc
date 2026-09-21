"use client";

import { ArrowRight, Phone, Envelope1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useLandingSection } from "@/hooks/useSiteContent";

interface CtaContent {
    title: string;
    subtitle: string;
    ctaLabel: string;
    phone: string;
    email: string;
}

const DEFAULT_CTA: CtaContent = {
    title: "Ready to bring your batches onto one system?",
    subtitle: "Leave your number - admissions will call back to walk you through Achiever & Pace batches, fees and enrollment.",
    ctaLabel: "Request callback",
    phone: "+91 00000 00000",
    email: "hello@srcc.example",
};

export default function CTASection() {
    const content = useLandingSection("home", "cta-banner", DEFAULT_CTA);
    if (!content) return null;
    const { title, subtitle, ctaLabel, phone, email } = content;
    return (
        <div className="bg-white pb-16 md:pb-24">
            <Container>
                <div
                    id="contact-us"
                    className="relative overflow-hidden rounded-3xl bg-[#11224E] px-6 py-14 md:px-16 md:py-20 text-center scroll-mt-24"
                >
                    <h2 className="relative text-2xl md:text-4xl font-extrabold text-white max-w-2xl mx-auto leading-tight">
                        {title}
                    </h2>
                    <p className="relative mt-4 text-slate-300 text-sm md:text-base max-w-md mx-auto">
                        {subtitle}
                    </p>

                    <form className="relative mt-8 max-w-md mx-auto flex flex-col sm:flex-row items-stretch gap-3 rounded-2xl bg-white p-2 sm:p-2.5 sm:rounded-full shadow-lg shadow-black/20">
                        <Input
                            type="tel"
                            name="phone"
                            placeholder="Your phone number"
                            className="!border-0 !ring-0 focus:!ring-0 sm:pl-5"
                            aria-label="Phone number"
                        />
                        <Button type="submit" size="md" icon={<ArrowRight />} className="!rounded-full shrink-0">
                            {ctaLabel}
                        </Button>
                    </form>

                    <div className="relative mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-slate-300">
                        <span className="inline-flex items-center gap-2">
                            <Phone className="w-4 h-4 text-[#F87B1B]" /> {phone}
                        </span>
                        <span className="inline-flex items-center gap-2">
                            <Envelope1 className="w-4 h-4 text-[#F87B1B]" /> {email}
                        </span>
                    </div>
                </div>
            </Container>
        </div>
    );
}
