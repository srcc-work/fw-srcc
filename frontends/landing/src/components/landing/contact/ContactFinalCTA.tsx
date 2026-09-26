"use client";

import { Phone, Message1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { useLandingSection } from "@/hooks/useSiteContent";

interface FinalCtaContent {
    eyebrow: string;
    title: string;
    description: string;
    phoneLabel: string;
    phoneHref: string;
    whatsappLabel: string;
    whatsappHref: string;
}

const DEFAULT_FINAL_CTA: FinalCtaContent = {
    eyebrow: "Direct walkthrough scheduling",
    title: "Ready to visit our Delhi campus?",
    description: "Schedule an in-person walkthrough with a senior faculty chair and tour the live-class setup today.",
    phoneLabel: "Call +91 11 4920 7722",
    phoneHref: "tel:+911149207722",
    whatsappLabel: "WhatsApp admissions",
    whatsappHref: "https://wa.me/919876543210",
};

export function ContactFinalCTA() {
    const content = useLandingSection("contact", "final-cta", DEFAULT_FINAL_CTA);
    if (!content) return null;
    return (
        <section id="visit" className="scroll-mt-20 bg-[#F87B1B]">
            <Container className="py-14 md:py-20 grid gap-8 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-8">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#11224E]">{content.eyebrow}</p>
                    <h2 className="mt-3 text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05] tracking-tight text-[#11224E]">
                        {content.title}
                    </h2>
                    <p className="mt-4 max-w-xl text-base text-[#11224E]/80">{content.description}</p>
                </div>
                <div className="lg:col-span-4 flex flex-col gap-3">
                    <Button href={content.phoneHref} size="lg" icon={<Phone />} className="w-full !bg-[#11224E] !text-white !border-[#11224E] hover:!bg-[#0c1a3d]">
                        {content.phoneLabel}
                    </Button>
                    <Button href={content.whatsappHref} variant="outline" size="lg" icon={<Message1 />} className="w-full !bg-white !text-[#11224E] !border-white">
                        {content.whatsappLabel}
                    </Button>
                </div>
            </Container>
        </section>
    );
}
