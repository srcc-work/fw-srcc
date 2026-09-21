"use client";

import { useState } from "react";
import { ChevronDown } from "@tailgrids/icons";

export interface AccordionItem {
    question: string;
    answer: string;
}

/** Single-open accordion (TailGrids FAQ pattern) - seeded here for the FAQ
 * section, reusable anywhere a click-to-expand Q&A list is needed. */
export function Accordion({ items }: { items: AccordionItem[] }) {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    return (
        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            {items.map((item, i) => {
                const isOpen = openIndex === i;
                return (
                    <div key={item.question} className={isOpen ? "bg-orange-50/30" : ""}>
                        <button
                            type="button"
                            onClick={() => setOpenIndex(isOpen ? null : i)}
                            aria-expanded={isOpen}
                            className={`w-full flex items-center justify-between gap-4 text-left px-5 py-4 md:px-6 md:py-5 transition-colors ${
                                isOpen ? "" : "hover:bg-slate-50"
                            }`}
                        >
                            <span className={`font-semibold text-sm md:text-base ${isOpen ? "text-[#F87B1B]" : "text-[#11224E]"}`}>
                                {item.question}
                            </span>
                            <ChevronDown
                                className={`w-5 h-5 shrink-0 text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180 text-[#F87B1B]" : ""}`}
                            />
                        </button>
                        <div
                            className={`grid transition-all duration-200 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
                        >
                            <div className="overflow-hidden">
                                <p className="px-5 pb-4 md:px-6 md:pb-5 text-sm text-slate-500 leading-relaxed border-t border-[#F87B1B]/40 pt-4 mt-0">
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
