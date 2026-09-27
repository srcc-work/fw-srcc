"use client";

import { SectionFrame } from "@/components/ui/SectionFrame";
import { Avatar } from "@/components/ui/Avatar";
import { useResults } from "@/hooks/useSiteContent";

export function ResultsGrid() {
    const results = useResults();
    return (
        <SectionFrame
            id="results"
            index="01"
            label="Results"
            title="Our recent toppers"
            intro="Scores are as reported by the students and verified against their marksheets before they are listed here."
            layout="stacked"
        >
            {results.length === 0 ? (
                <p className="border-t border-[#11224E] py-6 text-sm text-slate-600">Results will be published here as soon as they are announced.</p>
            ) : (
                <ul className="grid gap-px border border-slate-300 bg-slate-300 sm:grid-cols-2 lg:grid-cols-3">
                    {results.map((r) => (
                        <li key={r.id} className="flex flex-col bg-white p-6">
                            <div className="flex items-center gap-4">
                                {r.imageUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={r.imageUrl} alt={r.studentName} loading="lazy" className="h-14 w-14 rounded-full object-cover" />
                                ) : (
                                    <Avatar name={r.studentName} size={56} />
                                )}
                                <div className="min-w-0">
                                    <p className="truncate text-base font-black text-[#11224E]">{r.studentName}</p>
                                    <p className="truncate text-xs font-semibold text-slate-500">
                                        {r.exam}
                                        {r.year ? ` · ${r.year}` : ""}
                                    </p>
                                </div>
                            </div>
                            <p className="mt-5 text-4xl font-black tabular-nums tracking-tight text-[#11224E]">{r.score}</p>
                            {r.rankLabel && <p className="mt-1 text-xs font-bold uppercase tracking-[0.12em] text-[#F87B1B]">{r.rankLabel}</p>}
                            {r.quote && <p className="mt-4 text-sm leading-relaxed text-slate-600">&ldquo;{r.quote}&rdquo;</p>}
                        </li>
                    ))}
                </ul>
            )}
        </SectionFrame>
    );
}
