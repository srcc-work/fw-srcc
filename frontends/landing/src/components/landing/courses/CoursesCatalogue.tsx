"use client";

import useSWR from "swr";
import { ArrowRight } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Button } from "@/components/ui/Button";
import { clientJsonFetcher, type CatalogueItem } from "@/lib/siteContent";

function formatDate(iso: string): string {
    // Fixed locale + zone so server and client render the same string.
    return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</dt>
            <dd className="mt-1 text-sm font-semibold text-[#11224E]">{children}</dd>
        </div>
    );
}

/** Public batch catalogue. SSR-seeded (`initial`), then revalidated by SWR;
 * `null` = the catalogue endpoint was unreachable (distinct from "no open
 * batches"), so the visitor is pointed at admissions instead of seeing an
 * unexplained empty page. */
export function CoursesCatalogue({ initial }: { initial: CatalogueItem[] | null }) {
    const { data } = useSWR<{ items: CatalogueItem[] } | null>(
        "catalogue",
        () => clientJsonFetcher<{ items: CatalogueItem[] }>("/public/catalogue"),
        { fallbackData: initial ? { items: initial } : undefined, revalidateOnFocus: false },
    );
    const items = data?.items ?? null;

    return (
        <SectionFrame
            id="batches"
            index="01"
            label="Open batches"
            title="Choose your batch"
            intro="Fees are billed once per batch, covering every subject in it. Admin assigns your section after your registration is reviewed."
        >
            {items === null ? (
                <p className="border-t border-[#11224E] py-6 text-sm text-slate-600">
                    The batch list is unavailable right now. Please <a href="/contact" className="font-bold text-[#11224E] underline decoration-[#F87B1B]">contact admissions</a>.
                </p>
            ) : items.length === 0 ? (
                <p className="border-t border-[#11224E] py-6 text-sm text-slate-600">No batches are open for enrollment right now. Check back soon.</p>
            ) : (
                <ol className="border-t border-[#11224E]">
                    {items.map((c, i) => (
                        <li key={c.id} className="border-b border-slate-300 py-8">
                            <div className="grid gap-6 md:grid-cols-12">
                                <div className="md:col-span-7">
                                    <p className="text-xs font-bold tabular-nums text-[#F87B1B]">
                                        {String(i + 1).padStart(2, "0")}
                                        {c.featured && <span className="ml-3 rounded bg-[#11224E] px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-white">Featured</span>}
                                    </p>
                                    <h3 className="mt-2 text-2xl font-black tracking-tight text-[#11224E]">{c.name}</h3>
                                    {c.subjects.length > 0 && <p className="mt-2 text-sm font-semibold text-slate-700">{c.subjects.join(" / ")}</p>}
                                    {c.description && <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600">{c.description}</p>}
                                </div>
                                <dl className="grid grid-cols-2 gap-5 md:col-span-3 md:grid-cols-1">
                                    <Fact label="Fee">{c.fee > 0 ? <>&#8377;{c.fee.toLocaleString("en-IN")} / month</> : "On request"}</Fact>
                                    <Fact label="Next start">{c.startDate ? formatDate(c.startDate) : "To be announced"}</Fact>
                                    {c.seatsLeft !== null && (
                                        <Fact label="Seats left">{c.seatsLeft > 0 ? c.seatsLeft : "Waitlist"}</Fact>
                                    )}
                                </dl>
                                <div className="md:col-span-2 md:self-end md:justify-self-end">
                                    <Button href="/register" size="sm" variant="secondary" icon={<ArrowRight />} iconPosition="right">
                                        Apply
                                    </Button>
                                </div>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </SectionFrame>
    );
}
