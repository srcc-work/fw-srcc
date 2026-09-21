"use client";

import { Check } from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectIndicator,
    SelectContent,
    SelectItem,
} from "@/components/tailgrids/core/select";
import { useLandingSection } from "@/hooks/useSiteContent";

interface CounsellingContent {
    eyebrow: string;
    title: string;
    description: string;
    checklist: string[];
}

const DEFAULT_COUNSELLING: CounsellingContent = {
    eyebrow: "Personal academic evaluation",
    title: "Book a diagnostic consultation with a subject chair",
    description:
        "Bring recent test papers and problem notes. A faculty chair runs a free 30-minute diagnostic to identify weak topics before batch allocation.",
    checklist: [
        "Direct diagnosis by a senior subject chair, not a sales representative",
        "Personalised study roadmap aligned to Class 11/12 school boards",
        "Full review of test-taking pace and scoring gaps",
    ],
};

export function TeamCounsellingForm() {
    const content = useLandingSection("team", "counselling", DEFAULT_COUNSELLING);
    if (!content) return null;
    return (
        <Section tone="surface" id="counselling">
            <Card padding="lg" className="overflow-visible">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-7">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#F87B1B] mb-3">{content.eyebrow}</p>
                        <h3 className="text-2xl sm:text-3xl font-extrabold text-[#11224E]">
                            {content.title}
                        </h3>
                        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                            {content.description}
                        </p>
                        <div className="mt-6 space-y-2.5 text-sm text-slate-700">
                            {content.checklist.map((c) => (
                                <div key={c} className="flex items-start gap-2">
                                    <Check className="w-4 h-4 text-[#F87B1B] shrink-0 mt-0.5" />
                                    <span>{c}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="lg:col-span-5 bg-[#F4F6FB] rounded-2xl p-6 border border-slate-200">
                        <h4 className="text-base font-bold text-[#11224E] mb-4">Request a callback</h4>
                        <form className="space-y-3">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Student / parent name</label>
                                <Input type="text" name="name" placeholder="e.g. Rajesh Malhotra" required />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Mobile number</label>
                                    <Input type="tel" name="phone" placeholder="+91 98765 43210" required />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Target batch</label>
                                    <Select name="targetBatch" aria-label="Target batch" defaultSelectedKey="achiever-xi">
                                        <SelectTrigger className="w-full rounded-xl px-4 py-3">
                                            <SelectValue />
                                            <SelectIndicator />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem id="achiever-xi">Achiever XI</SelectItem>
                                            <SelectItem id="achiever-xii">Achiever XII</SelectItem>
                                            <SelectItem id="pace-xi">Pace XI</SelectItem>
                                            <SelectItem id="pace-xii">Pace XII</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <Button type="submit" className="w-full mt-1">Schedule diagnostic audit</Button>
                            <p className="text-[10px] text-center text-slate-500 mt-1">
                                Strict privacy guarantee. No third-party marketing calls.
                            </p>
                        </form>
                    </div>
                </div>
            </Card>
        </Section>
    );
}
