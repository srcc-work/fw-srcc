"use client";

import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Accordion, type AccordionItem } from "@/components/ui/Accordion";
import { useLandingSection } from "@/hooks/useSiteContent";

const DEFAULT_FAQS: AccordionItem[] = [
    {
        question: "Can I meet the subject faculty chair before enrolling?",
        answer: "Yes. Every prospective student meets a subject chair or the Academic Dean for a free 30-minute diagnostic review before registration - we don't route admissions through a sales team.",
    },
    {
        question: "How soon will a counsellor contact me?",
        answer: "Within 2 hours of submitting the enquiry form above, over phone or email - whichever you provide.",
    },
    {
        question: "Is parking available for a campus visit?",
        answer: "Yes, dedicated visitor parking is available at the Delhi campus. Mention your appointment time when you arrive at the front gate.",
    },
    {
        question: "What should I bring to the diagnostic session?",
        answer: "Recent school mark sheets, any prior test scorecards, and a note of the batch (Achiever or Pace) you're considering - that's enough for the chair to run a useful diagnostic.",
    },
];

export function ContactFAQ() {
    const faqs = useLandingSection("contact", "faq", DEFAULT_FAQS);
    if (!faqs) return null;
    return (
        <Section tone="white">
            <SectionHeading eyebrow="Questions" title="Frequently asked questions" />
            <div className="max-w-3xl mx-auto">
                <Accordion items={faqs} />
            </div>
        </Section>
    );
}
