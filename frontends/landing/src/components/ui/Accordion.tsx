"use client";

import { useState } from "react";

export interface AccordionItem {
    question: string;
    answer: string;
}

/** Single-open ruled accordion: flush hairline rows with a plus/minus
 * marker, no outer box - reused by the home and contact FAQs. */
export function Accordion({ items }: { items: AccordionItem[] }) {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    return (
        <div className="border-t border-slate-300">
            {items.map((item, i) => {
                const isOpen = openIndex === i;
                return (
                    <div key={item.question} className="border-b border-slate-300">
                        <button
                            type="button"
                            onClick={() => setOpenIndex(isOpen ? null : i)}
                            aria-expanded={isOpen}
                            className="w-full flex items-start justify-between gap-6 text-left py-5 md:py-6"
                        >
                            <span className="flex items-baseline gap-4 md:gap-6">
                                <span className="w-7 shrink-0 text-xs font-bold tabular-nums text-slate-400">
                                    {String(i + 1).padStart(2, "0")}
                                </span>
                                <span className={`font-bold text-base md:text-lg leading-snug ${isOpen ? "text-[#F87B1B]" : "text-[#11224E]"}`}>
                                    {item.question}
                                </span>
                            </span>
                            <span
                                aria-hidden
                                className={`mt-0.5 shrink-0 text-2xl leading-none font-light ${isOpen ? "text-[#F87B1B]" : "text-[#11224E]"}`}
                            >
                                {isOpen ? "−" : "+"}
                            </span>
                        </button>
                        <div className={`grid transition-all duration-200 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                            <div className="overflow-hidden">
                                <p className="pl-11 md:pl-13 pr-10 pb-6 text-sm md:text-base text-slate-600 leading-relaxed max-w-2xl">
                                    {item.answer}
                                </p>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
