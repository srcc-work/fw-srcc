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
        <div id="visit" className="bg-[#11224E] py-14 scroll-mt-20">
            <Container className="flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="max-w-2xl text-center md:text-left">
                    <p className="inline-flex items-center gap-2 text-[#F87B1B] text-xs font-bold uppercase tracking-wider mb-2">
                        <span className="w-2 h-2 rounded-full bg-[#F87B1B]" />
                        {content.eyebrow}
                    </p>
                    <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-tight">
                        {content.title}
                    </h2>
                    <p className="text-slate-300 text-sm sm:text-base mt-2">
                        {content.description}
                    </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto shrink-0">
                    <Button href={content.phoneHref} size="lg" icon={<Phone />} className="w-full sm:w-auto">
                        {content.phoneLabel}
                    </Button>
                    <Button
                        href={content.whatsappHref}
                        variant="outline"
                        size="lg"
                        icon={<Message1 />}
                        className="w-full sm:w-auto !bg-white/10 !text-white !border-white/20 hover:!bg-white/20"
                    >
                        {content.whatsappLabel}
                    </Button>
                </div>
            </Container>
        </div>
    );
}
