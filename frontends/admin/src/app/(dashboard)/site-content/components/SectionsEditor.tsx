"use client";

import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { Pencil1, Eye, EyeDisabled } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FilterPills } from "@/components/ui/FilterPills";
import { Textarea, Switch } from "@/components/ui/FormFields";
import { StructuredPayloadEditor } from "./StructuredPayloadEditor";
import { saveSection, useSiteContentAdmin, type SectionRow } from "./useSiteContentAdmin";

// Config pages are edited in their own tabs (Forms / Navigation & footer /
// SEO / Layout); everything else is copy for a specific page block.
const CONFIG_PAGES = new Set(["forms", "formdef", "global", "seo", "layout", "apply", "register", "courses", "results", "gallery", "blog", "catalogue"]);

const PAGE_LABEL: Record<string, string> = { home: "Home", about: "About", team: "Team", contact: "Contact" };

/** Copy editor for every generic content block (hero text, stats numbers,
 * feature cards, timeline, ...): structured fields instead of raw JSON, plus a
 * per-block show/hide. Hidden blocks disappear from the live site entirely. */
export function SectionsEditor({ token }: { token: string }) {
    const notifications = useNotifications();
    const { isLoading, sections, mutate } = useSiteContentAdmin(token);
    const content = sections.filter((s) => !CONFIG_PAGES.has(s.page));
    const pages = Array.from(new Set(content.map((s) => s.page)));
    const [page, setPage] = useState("");
    const activePage = page && pages.includes(page) ? page : pages[0] ?? "";
    const rows = content.filter((s) => s.page === activePage);

    const [editing, setEditing] = useScreen<SectionRow | null>("section", null);
    const [draft, setDraft] = useState<any>(null);
    const [raw, setRaw] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const open = (row: SectionRow) => {
        setEditing(row);
        setDraft(structuredClone(row.payload));
        setRaw(null);
    };

    const toggleVisible = async (row: SectionRow) => {
        try {
            await saveSection(token, row, row.page, row.sectionKey, { isVisible: !row.isVisible });
            await mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const save = async () => {
        if (!editing) return;
        let payload = draft;
        if (raw !== null) {
            try {
                payload = JSON.parse(raw);
            } catch {
                notifications.show({ title: "Validation", message: "Advanced JSON is not valid.", color: "yellow" });
                return;
            }
        }
        setSaving(true);
        try {
            await saveSection(token, editing, editing.page, editing.sectionKey, { payload });
            setEditing(null);
            await mutate();
            notifications.show({ title: "Saved", message: "Section updated on the live site.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    if (isLoading) return <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>;
    if (pages.length === 0) return <p className="text-sm text-center py-6" style={{ color: "var(--text-muted)" }}>No content sections yet.</p>;

    return (
        <div>
            <div className="mb-4">
                <FilterPills
                    options={pages.map((p) => ({ value: p, label: PAGE_LABEL[p] ?? p, count: content.filter((s) => s.page === p).length }))}
                    value={activePage}
                    onChange={setPage}
                />
            </div>
            <div className="rounded-xl border" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                {rows.map((row) => (
                    <div
                        key={row.id}
                        className="flex items-center gap-3 px-4 py-3 border-b last:border-b-0"
                        style={{ borderColor: "var(--border)", opacity: row.isVisible ? 1 : 0.55 }}
                    >
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{row.sectionKey}</p>
                            <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                                {String(row.payload?.title ?? row.payload?.heading ?? row.payload?.eyebrow ?? Object.keys(row.payload ?? {}).slice(0, 4).join(", "))}
                            </p>
                        </div>
                        {!row.isVisible && <span className="text-[10px] font-bold uppercase text-red-600">Hidden</span>}
                        <button
                            type="button"
                            aria-label={row.isVisible ? `Hide ${row.sectionKey}` : `Show ${row.sectionKey}`}
                            onClick={() => toggleVisible(row)}
                            className="w-8 h-8 flex items-center justify-center rounded-md border"
                            style={{ borderColor: "var(--border)", color: "var(--text-primary)" }}
                        >
                            {row.isVisible ? <Eye size={15} /> : <EyeDisabled size={15} />}
                        </button>
                        <button
                            type="button"
                            aria-label={`Edit ${row.sectionKey}`}
                            onClick={() => open(row)}
                            className="w-8 h-8 flex items-center justify-center rounded-md text-white"
                            style={{ backgroundColor: colors.primary }}
                        >
                            <Pencil1 size={15} />
                        </button>
                    </div>
                ))}
            </div>

            <Modal opened={!!editing} onClose={() => setEditing(null)} title={editing ? `${PAGE_LABEL[editing.page] ?? editing.page} / ${editing.sectionKey}` : ""} size="md" placement="drawer">
                {editing && (
                    <div className="flex flex-col gap-4">
                        {raw === null ? (
                            <StructuredPayloadEditor value={draft} sample={editing.payload} onChange={setDraft} />
                        ) : (
                            <Textarea label="Advanced: raw JSON" minRows={14} value={raw} onChange={setRaw} />
                        )}
                        <Switch
                            label="Advanced: edit raw JSON"
                            checked={raw !== null}
                            onChange={(on) => setRaw(on ? JSON.stringify(draft, null, 2) : null)}
                        />
                        <div className="screen-actions">
                            <Button variant="outline" color="gray" onClick={() => setEditing(null)}>Cancel</Button>
                            <Button loading={saving} onClick={save} color={colors.primary}>Save</Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
