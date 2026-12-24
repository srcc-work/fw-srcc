"use client";

import { Mascot } from "@/components/mascot/Mascot";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Accordion } from "@/components/ui/Accordion";
import { useFaqs } from "@/hooks/useSiteContent";
import type { FaqRow } from "@/lib/siteContent";

const DEFAULT_FAQS: FaqRow[] = [
    {
        id: "default-1",
        question: "How do I enroll my child?",
        answer:
            "Enrollment goes through admin, not a public sign-up form - reach out via the contact form below and we'll set up the account directly in the correct batch and section.",
        category: null,
        sortOrder: 0,
        isVisible: true,
    },
    {
        id: "default-2",
        question: "What happens if we miss a live class?",
        answer:
            "Every live class is recorded automatically and shows up in the student dashboard shortly after it ends, so a missed class is never a lost class.",
        category: null,
        sortOrder: 1,
        isVisible: true,
    },
    {
        id: "default-3",
        question: "Can we switch from Pace to Achiever later?",
        answer:
            "Yes - batch-change requests are reviewed by admin and, once approved, move the student into the new class from the next billing cycle.",
        category: null,
        sortOrder: 2,
        isVisible: true,
    },
    {
        id: "default-4",
        question: "How is the fee billed?",
        answer:
            "Fees are billed per class (Achiever or Pace), not per subject - one fee covers every subject in that track. Once enrolled, students get their own login to view and pay fees online at any time.",
        category: null,
        sortOrder: 3,
        isVisible: true,
    },
    {
        id: "default-5",
        question: "Do you offer test series outside live classes?",
        answer:
            "Yes - objective and subjective test series are available from each student's Performance tab, with topic-level weak-point analysis after every attempt.",
        category: null,
        sortOrder: 4,
        isVisible: true,
    },
];

export default function FAQSection() {
    const faqs = useFaqs(DEFAULT_FAQS);
    if (faqs.length === 0) return null;
    return (
        <SectionFrame
            id="faq"
            label="Questions"
            title="Asked often, answered plainly"
            intro="Can't find yours? The admissions desk replies within two hours."
            aside={
                <div>
                    <a href="/contact" className="text-sm font-bold text-[#F87B1B] hover:underline">
                        Ask admissions &rarr;
                    </a>
                    <Mascot pose="read" size={168} className="mt-10 hidden lg:block" />
                </div>
            }
        >
            <Accordion items={faqs} />
        </SectionFrame>
    );
}
