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
        <section id="contact-us" className="scroll-mt-20 bg-[#F87B1B]">
            <Container className="py-16 md:py-24 grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-16">
                <div className="lg:col-span-7">
                    <h2 className="text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05] tracking-tight text-[#11224E]">{title}</h2>
                    <p className="mt-5 max-w-lg text-base md:text-lg leading-relaxed text-[#11224E]/80">{subtitle}</p>
                    <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm font-bold text-[#11224E]">
                        <li className="inline-flex items-center gap-2"><Phone className="w-4 h-4" /> {phone}</li>
                        <li className="inline-flex items-center gap-2"><Envelope1 className="w-4 h-4" /> {email}</li>
                    </ul>
                </div>
                <form className="lg:col-span-5 rounded-lg bg-white p-5 md:p-6 flex flex-col gap-3">
                    <label htmlFor="cta-phone" className="text-xs font-bold uppercase tracking-[0.14em] text-[#11224E]">
                        Your phone number
                    </label>
                    <Input id="cta-phone" type="tel" name="phone" placeholder="+91 98765 43210" />
                    <Button type="submit" size="md" variant="secondary" icon={<ArrowRight />} className="w-full">
                        {ctaLabel}
                    </Button>
                </form>
            </Container>
        </section>
    );
}
