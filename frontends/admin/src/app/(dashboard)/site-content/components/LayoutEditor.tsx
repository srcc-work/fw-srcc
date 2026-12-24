"use client";

import { useState } from "react";
import { Check, ChevronUp, ChevronDown, Eye, EyeDisabled } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { Button } from "@/components/ui/Button";
import { FilterPills } from "@/components/ui/FilterPills";
import { saveSection, useSiteContentAdmin } from "./useSiteContentAdmin";

// Block catalogue per page - ids must match `DEFAULT_LAYOUT` in landing's
// lib/pageConfig.ts and the `blocks` map in that page's app/**/page.tsx.
const LAYOUT_BLOCKS: Record<string, { id: string; label: string }[]> = {
    home: [
        { id: "hero", label: "Hero" },
        { id: "programs", label: "Classes" },
        { id: "videos", label: "Videos and podcasts" },
        { id: "ads", label: "Ads" },
        { id: "links", label: "Useful links" },
        { id: "features", label: "Features" },
        { id: "stats", label: "Stats strip" },
        { id: "testimonials", label: "Testimonials" },
        { id: "personas", label: "Personas" },
        { id: "faq", label: "FAQ" },
        { id: "cta", label: "Call to action" },
    ],
    about: [
        { id: "hero", label: "Hero" },
        { id: "mission-vision", label: "Mission & vision" },
        { id: "timeline", label: "Timeline" },
        { id: "stats", label: "Stats banner" },
        { id: "values", label: "Values" },
        { id: "facilities", label: "Facilities" },
        { id: "faculty-board", label: "Faculty board" },
        { id: "cta", label: "Call to action" },
    ],
    team: [
        { id: "hero", label: "Hero" },
        { id: "leadership", label: "Leadership" },
        { id: "faculty-grid", label: "Faculty grid" },
        { id: "pedagogy-pillars", label: "Pedagogy pillars" },
        { id: "counselling", label: "Counselling form" },
        { id: "recruitment-cta", label: "Recruitment call to action" },
    ],
    contact: [
        { id: "hero", label: "Hero" },
        { id: "form", label: "Enquiry form" },
        { id: "faq", label: "FAQ" },
        { id: "campus-life", label: "Campus life" },
        { id: "final-cta", label: "Final call to action" },
    ],
};

const PAGE_OPTIONS = [
    { value: "home", label: "Home" },
    { value: "about", label: "About" },
    { value: "team", label: "Team" },
    { value: "contact", label: "Contact" },
];

/** Reorder + show/hide the blocks of each landing page. Stored as
 * `layout/<page>` = { order, hidden }; landing renders via `PageBlocks`. */
export function LayoutEditor({ token }: { token: string }) {
    const notifications = useNotifications();
    const { isLoading, find, mutate } = useSiteContentAdmin(token);
    const [page, setPage] = useState("home");
    const [drafts, setDrafts] = useState<Record<string, { order: string[]; hidden: string[] }>>({});
    const [saving, setSaving] = useState(false);

    const catalogue = LAYOUT_BLOCKS[page];
    const row = find("layout", page);
    const stored = row?.payload ?? { order: [], hidden: [] };
    const base = drafts[page] ?? {
        order: [...(stored.order ?? []).filter((id: string) => catalogue.some((b) => b.id === id)), ...catalogue.map((b) => b.id).filter((id) => !(stored.order ?? []).includes(id))],
        hidden: stored.hidden ?? [],
    };
    const dirty = !!drafts[page];
    const setDraft = (next: { order: string[]; hidden: string[] }) => setDrafts((d) => ({ ...d, [page]: next }));

    const move = (i: number, dir: -1 | 1) => {
        const order = [...base.order];
        const j = i + dir;
        if (j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        setDraft({ ...base, order });
    };
    const toggle = (id: string) =>
        setDraft({ ...base, hidden: base.hidden.includes(id) ? base.hidden.filter((h) => h !== id) : [...base.hidden, id] });

    const save = async () => {
        setSaving(true);
        try {
            await saveSection(token, row, "layout", page, { payload: base });
            setDrafts((d) => {
                const { [page]: _drop, ...rest } = d;
                return rest;
            });
            await mutate();
            notifications.show({ title: "Saved", message: "Page layout updated on the live site.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-[720px]">
            <p className="text-sm mb-4" style={{ color: "var(--text-muted)" }}>
                Reorder and show or hide whole blocks on each page. The masthead-style hero usually stays first.
            </p>
            <div className="mb-4">
                <FilterPills options={PAGE_OPTIONS} value={page} onChange={setPage} />
            </div>
            <div className="rounded-xl border" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                {isLoading ? (
                    <p className="p-4 text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>
                ) : (
                    <ol>
                        {base.order.map((id, i) => {
                            const block = catalogue.find((b) => b.id === id);
                            if (!block) return null;
                            const hidden = base.hidden.includes(id);
                            return (
                                <li
                                    key={id}
                                    className="flex items-center gap-3 px-4 py-3 border-b last:border-b-0"
                                    style={{ borderColor: "var(--border)", opacity: hidden ? 0.55 : 1 }}
                                >
                                    <span className="w-6 text-xs font-bold tabular-nums" style={{ color: "var(--text-muted)" }}>{String(i + 1).padStart(2, "0")}</span>
                                    <span className="flex-1 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{block.label}</span>
                                    {hidden && <span className="text-[10px] font-bold uppercase text-red-600">Hidden</span>}
                                    <button type="button" aria-label={`Move ${block.label} up`} disabled={i === 0} onClick={() => move(i, -1)} className="w-7 h-7 flex items-center justify-center rounded-md border disabled:opacity-30" style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
                                        <ChevronUp size={14} />
                                    </button>
                                    <button type="button" aria-label={`Move ${block.label} down`} disabled={i === base.order.length - 1} onClick={() => move(i, 1)} className="w-7 h-7 flex items-center justify-center rounded-md border disabled:opacity-30" style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
                                        <ChevronDown size={14} />
                                    </button>
                                    <button type="button" aria-label={hidden ? `Show ${block.label}` : `Hide ${block.label}`} onClick={() => toggle(id)} className="w-7 h-7 flex items-center justify-center rounded-md border" style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}>
                                        {hidden ? <EyeDisabled size={14} /> : <Eye size={14} />}
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </div>
            <div className="flex justify-end mt-4">
                <Button loading={saving} disabled={!dirty} onClick={save} color={colors.primary}>
                    <Check size={16} className="mr-1" />
                    Save layout
                </Button>
            </div>
        </div>
    );
}
