"use client";

import { SectionFrame } from "@/components/ui/SectionFrame";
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
        <SectionFrame id="counselling" index="04" label="Diagnostic" title={content.title} intro={content.description}>
            <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
                <ol className="border-t border-[#11224E] self-start">
                    {content.checklist.map((c, i) => (
                        <li key={c} className="flex items-baseline gap-4 border-b border-slate-300 py-4 text-sm text-slate-700">
                            <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                            {c}
                        </li>
                    ))}
                </ol>
                <form className="space-y-3 rounded-lg border border-slate-300 bg-white p-6">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F87B1B]">{content.eyebrow}</p>
                    <h3 className="text-base font-black text-[#11224E]">Request a callback</h3>
                    <div>
                        <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Student / parent name</label>
                        <Input type="text" name="name" placeholder="e.g. Rajesh Malhotra" required />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Mobile number</label>
                            <Input type="tel" name="phone" placeholder="+91 98765 43210" required />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Target batch</label>
                            <Select name="targetBatch" aria-label="Target batch" defaultSelectedKey="achiever-xi">
                                <SelectTrigger className="w-full rounded-md px-4 py-3">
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
                    <p className="text-[10px] text-center text-slate-500">Strict privacy guarantee. No third-party marketing calls.</p>
                </form>
            </div>
        </SectionFrame>
    );
}
