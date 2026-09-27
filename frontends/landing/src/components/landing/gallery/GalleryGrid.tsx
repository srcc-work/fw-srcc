"use client";

import { useEffect, useMemo, useState } from "react";
import { Xmark } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { useGallery } from "@/hooks/useSiteContent";
import type { GalleryRow } from "@/lib/siteContent";

const ALL = "__all";

export function GalleryGrid() {
    const items = useGallery();
    const [category, setCategory] = useState(ALL);
    const [open, setOpen] = useState<GalleryRow | null>(null);

    const categories = useMemo(() => Array.from(new Set(items.map((i) => i.category).filter((c): c is string => !!c))), [items]);
    const visible = category === ALL ? items : items.filter((i) => i.category === category);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open]);

    return (
        <SectionFrame id="gallery" index="01" label="Gallery" title="Moments from campus" layout="stacked">
            {items.length === 0 ? (
                <p className="border-t border-[#11224E] py-6 text-sm text-slate-600">Photos will appear here soon.</p>
            ) : (
                <>
                    {categories.length > 0 && (
                        <div role="tablist" aria-label="Gallery categories" className="mb-8 flex flex-wrap gap-2">
                            {[ALL, ...categories].map((c) => {
                                const active = c === category;
                                return (
                                    <button
                                        key={c}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setCategory(c)}
                                        className={`rounded-md border px-3.5 py-2 text-xs font-bold transition-colors ${
                                            active ? "border-[#11224E] bg-[#11224E] text-white" : "border-slate-300 bg-white text-slate-600 hover:border-[#11224E]"
                                        }`}
                                    >
                                        {c === ALL ? "All" : c}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3">
                        {visible.map((g) => (
                            <li key={g.id} className="mb-4 break-inside-avoid">
                                <button type="button" onClick={() => setOpen(g)} className="group block w-full overflow-hidden rounded-lg border border-slate-300 bg-white text-left">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={g.imageUrl} alt={g.caption || "Gallery photo"} loading="lazy" className="w-full object-cover" />
                                    {g.caption && <span className="block border-t border-slate-300 px-4 py-3 text-sm font-semibold text-[#11224E]">{g.caption}</span>}
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            {open && (
                <div role="dialog" aria-modal="true" aria-label={open.caption || "Photo"} className="fixed inset-0 z-50 flex items-center justify-center bg-[#11224E]/90 p-4" onClick={() => setOpen(null)}>
                    <button type="button" aria-label="Close photo" onClick={() => setOpen(null)} className="absolute right-4 top-4 rounded-md bg-white p-2 text-[#11224E]">
                        <Xmark className="h-5 w-5" />
                    </button>
                    <figure className="max-h-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={open.imageUrl} alt={open.caption || "Gallery photo"} className="max-h-[80vh] w-auto rounded-lg" />
                        {open.caption && <figcaption className="mt-3 text-center text-sm font-semibold text-white">{open.caption}</figcaption>}
                    </figure>
                </div>
            )}
        </SectionFrame>
    );
}
