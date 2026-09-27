"use client";

import { useState } from "react";
import useSWR from "swr";
import { Check } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { TextInput, Textarea, NumberInput, Switch } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { saveSection, useSiteContentAdmin, type SectionRow } from "./useSiteContentAdmin";

interface Override { hidden: boolean; featured: boolean; title: string; blurb: string; sortOrder: number }
const EMPTY: Override = { hidden: false, featured: false, title: "", blurb: "", sortOrder: 0 };

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

function CohortRow({ token, cohort, row, onSaved }: { token: string; cohort: any; row: SectionRow | null; onSaved: () => Promise<unknown> }) {
    const notifications = useNotifications();
    const saved: Override = { ...EMPTY, ...(row?.payload ?? {}) };
    const [draft, setDraft] = useState<Override | null>(null);
    const [saving, setSaving] = useState(false);
    const value = draft ?? saved;
    const patch = (p: Partial<Override>) => setDraft({ ...value, ...p });

    const handleSave = async () => {
        if (!draft) return;
        setSaving(true);
        try {
            await saveSection(token, row, "catalogue", `cohort:${cohort.id}`, { payload: draft });
            setDraft(null);
            await onSaved();
            notifications.show({ title: "Saved", message: `${cohort.name} updated on the public catalogue.`, color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <li className="rounded-lg border p-4" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{cohort.name}</p>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {cohort.grade} · &#8377;{Number(cohort.fee ?? 0).toLocaleString("en-IN")}{cohort.isActive === false ? " · inactive (never listed)" : ""}
                    </p>
                </div>
                <Button size="sm" loading={saving} disabled={!draft} onClick={handleSave} color={colors.primary}>
                    <Check size={14} className="mr-1" />Save
                </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <Switch label="Listed on the site" checked={!value.hidden} onChange={(listed) => patch({ hidden: !listed })} />
                <Switch label="Featured (shown first)" checked={value.featured} onChange={(featured) => patch({ featured })} />
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
                <TextInput label="Display name (blank = batch name)" value={value.title} onChange={(title) => patch({ title })} />
                <NumberInput label="Sort order (lower first)" value={value.sortOrder} onChange={(v) => patch({ sortOrder: v === "" ? 0 : Number(v) })} />
            </div>
            <div className="mt-3">
                <Textarea label="Description (blank = batch description)" minRows={2} value={value.blurb} onChange={(blurb) => patch({ blurb })} />
            </div>
        </li>
    );
}

/** Per-batch controls for the public /courses catalogue: hide, feature, and
 * override name/description. Fee, subjects, start date and seats always come
 * from the real batch data. Stored as `catalogue/cohort:<id>` rows. */
export function CatalogueOverridesEditor({ token }: { token: string }) {
    const { data, isLoading } = useSWR(token ? ["/admin/cohorts", token] : null, fetcher);
    const { find, mutate } = useSiteContentAdmin(token);
    const cohorts: any[] = data?.cohorts ?? [];

    if (isLoading) return <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>;
    if (cohorts.length === 0) return <p className="text-sm" style={{ color: "var(--text-muted)" }}>No batches exist yet - create one under Batches first.</p>;

    return (
        <ul className="flex flex-col gap-3 max-w-[760px]">
            {cohorts.map((c) => (
                <CohortRow key={c.id} token={token} cohort={c} row={find("catalogue", `cohort:${c.id}`)} onSaved={mutate} />
            ))}
        </ul>
    );
}
