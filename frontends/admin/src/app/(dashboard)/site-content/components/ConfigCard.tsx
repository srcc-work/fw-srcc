"use client";

import { useState } from "react";
import { Check } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { Button } from "@/components/ui/Button";
import { StructuredPayloadEditor, type Labels } from "./StructuredPayloadEditor";
import { saveSection, useSiteContentAdmin } from "./useSiteContentAdmin";

/** One admin-editable config row (`landing_sections` page+key) rendered as a
 * card with the structured editor and its own Save. Config rows are seeded
 * from the landing app's defaults (`scripts/seedLandingConfig.ts`); a missing
 * row is created on first save. */
export function ConfigCard({
    token,
    page,
    sectionKey,
    title,
    description,
    labels,
}: {
    token: string;
    page: string;
    sectionKey: string;
    title: string;
    description?: string;
    labels?: Labels;
}) {
    const notifications = useNotifications();
    const { isLoading, find, mutate } = useSiteContentAdmin(token);
    const row = find(page, sectionKey);
    const [draft, setDraft] = useState<any>(null);
    const [saving, setSaving] = useState(false);

    const value = draft ?? row?.payload ?? null;
    const dirty = draft !== null;

    const handleSave = async () => {
        if (!dirty) return;
        setSaving(true);
        try {
            await saveSection(token, row, page, sectionKey, { payload: draft });
            setDraft(null);
            await mutate();
            notifications.show({ title: "Saved", message: `${title} updated on the live site.`, color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="rounded-xl border p-4" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
            <header className="flex items-start justify-between gap-3 mb-4">
                <div className="min-w-0">
                    <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{title}</h3>
                    {description && <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{description}</p>}
                </div>
                <Button size="sm" loading={saving} disabled={!dirty} onClick={handleSave} color={colors.primary}>
                    <Check size={14} className="mr-1" />
                    Save
                </Button>
            </header>
            {isLoading ? (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>
            ) : value === null ? (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Not seeded yet - the site is using its built-in defaults. Run <code>bun run scripts/seedLandingConfig.ts</code> in services to make it editable here.
                </p>
            ) : (
                <StructuredPayloadEditor value={value} sample={row?.payload} labels={labels} onChange={(v) => setDraft(v)} />
            )}
        </section>
    );
}
