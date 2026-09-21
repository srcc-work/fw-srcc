"use client";

import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Accordion, type AccordionItem } from "@/components/ui/Accordion";
import { useLandingSection } from "@/hooks/useSiteContent";

const DEFAULT_FAQS: AccordionItem[] = [
    {
        question: "How do I enroll my child?",
        answer:
            "Enrollment goes through admin, not a public sign-up form - reach out via the contact form below and we'll set up the account directly in the correct batch and section.",
    },
    {
        question: "What happens if we miss a live class?",
        answer:
            "Every live class is recorded automatically and shows up in the student dashboard shortly after it ends, so a missed class is never a lost class.",
    },
    {
        question: "Can we switch from Pace to Achiever later?",
        answer:
            "Yes - batch-change requests are reviewed by admin and, once approved, move the student into the new cohort from the next billing cycle.",
    },
    {
        question: "How is the fee billed?",
        answer:
            "Fees are billed per cohort (Achiever or Pace), not per subject - one fee covers every subject in that track. Once enrolled, students get their own login to view and pay fees online at any time.",
    },
    {
        question: "Do you offer test series outside live classes?",
        answer:
            "Yes - objective and subjective test series are available from each student's Performance tab, with topic-level weak-point analysis after every attempt.",
    },
];

export default function FAQSection() {
    const faqs = useLandingSection("home", "faq", DEFAULT_FAQS);
    if (!faqs) return null;
    return (
        <Section tone="white" id="faq">
            <SectionHeading eyebrow="Questions" title="Frequently asked questions" />
            <div className="max-w-3xl mx-auto">
                <Accordion items={faqs} />
            </div>
        </Section>
    );
}
