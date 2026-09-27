"use client";

import { useState } from "react";
import { Check, Plus, Trash1, ChevronUp, ChevronDown } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { TextInput, Textarea, Select, Switch, TagsInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { saveSection, useSiteContentAdmin } from "./useSiteContentAdmin";

type FieldType = "text" | "email" | "tel" | "number" | "textarea" | "select" | "multiselect" | "checkbox" | "date" | "file";
interface Option { value: string; label: string }
interface FieldDef {
    key: string;
    type: FieldType;
    label: string;
    placeholder?: string;
    help?: string;
    required: boolean;
    enabled: boolean;
    core?: boolean;
    locked?: boolean;
    half?: boolean;
    options?: Option[];
}
interface FormDef {
    fields: FieldDef[];
    consentText: string;
    consentRequired: boolean;
    recipients: string[];
    autoReply: { enabled: boolean; subject: string; body: string };
}

const TYPE_OPTIONS: { value: FieldType; label: string }[] = [
    { value: "text", label: "Short text" },
    { value: "textarea", label: "Long text" },
    { value: "email", label: "Email" },
    { value: "tel", label: "Phone" },
    { value: "number", label: "Number" },
    { value: "date", label: "Date" },
    { value: "select", label: "Dropdown (one choice)" },
    { value: "multiselect", label: "Multiple choice chips" },
    { value: "checkbox", label: "Checkbox" },
];
const CHOICE_TYPES: FieldType[] = ["select", "multiselect"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function slug(label: string): string {
    const words = label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
    const camel = words.map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join("");
    return camel || "field";
}

function move<T>(list: T[], from: number, to: number): T[] {
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}

function OptionsEditor({ options, onChange }: { options: Option[]; onChange: (o: Option[]) => void }) {
    return (
        <div className="flex flex-col gap-2">
            <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>Choices</p>
            {options.map((o, i) => (
                <div key={i} className="flex items-end gap-2">
                    <div className="flex-1 min-w-0">
                        <TextInput
                            placeholder="Shown to visitor"
                            value={o.label}
                            onChange={(label) => onChange(options.map((x, j) => (j === i ? { value: x.value && x.value !== slug(x.label) ? x.value : slug(label), label } : x)))}
                        />
                    </div>
                    <div className="w-40 shrink-0">
                        <TextInput placeholder="Stored value" value={o.value} onChange={(value) => onChange(options.map((x, j) => (j === i ? { ...x, value } : x)))} />
                    </div>
                    <div className="flex shrink-0 gap-1 pb-1">
                        <Button size="xs" variant="outline" aria-label="Move choice up" disabled={i === 0} onClick={() => onChange(move(options, i, i - 1))}><ChevronUp size={14} /></Button>
                        <Button size="xs" variant="outline" aria-label="Move choice down" disabled={i === options.length - 1} onClick={() => onChange(move(options, i, i + 1))}><ChevronDown size={14} /></Button>
                        <Button size="xs" variant="outline" color="red" aria-label="Remove choice" onClick={() => onChange(options.filter((_, j) => j !== i))}><Trash1 size={14} /></Button>
                    </div>
                </div>
            ))}
            <div>
                <Button size="xs" variant="outline" onClick={() => onChange([...options, { value: "", label: "" }])}>
                    <Plus size={14} className="mr-1" />Add choice
                </Button>
            </div>
        </div>
    );
}

function FieldRow({
    field, index, total, onChange, onMove, onRemove,
}: {
    field: FieldDef; index: number; total: number;
    onChange: (f: FieldDef) => void; onMove: (to: number) => void; onRemove: () => void;
}) {
    const [open, setOpen] = useState(false);
    const patch = (p: Partial<FieldDef>) => onChange({ ...field, ...p });
    const typeLabel = TYPE_OPTIONS.find((t) => t.value === field.type)?.label ?? field.type;

    return (
        <li className="rounded-lg border" style={{ borderColor: "var(--border)", backgroundColor: field.enabled ? "var(--surface-card)" : "var(--surface)" }}>
            <div className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex-1 min-w-0 text-left">
                    <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                        {field.label || "(no label)"}
                        {field.required && <span className="text-red-600"> *</span>}
                    </p>
                    <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                        {typeLabel} · {field.key}{field.core ? " · built-in" : ""}{!field.enabled ? " · hidden" : ""}
                    </p>
                </button>
                <div className="flex shrink-0 gap-1">
                    <Button size="xs" variant="outline" aria-label="Move field up" disabled={index === 0} onClick={() => onMove(index - 1)}><ChevronUp size={14} /></Button>
                    <Button size="xs" variant="outline" aria-label="Move field down" disabled={index === total - 1} onClick={() => onMove(index + 1)}><ChevronDown size={14} /></Button>
                    {!field.core && (
                        <Button size="xs" variant="outline" color="red" aria-label="Remove field" onClick={onRemove}><Trash1 size={14} /></Button>
                    )}
                </div>
            </div>
            {open && (
                <div className="flex flex-col gap-3 border-t px-3 py-3" style={{ borderColor: "var(--border)" }}>
                    <TextInput label="Label" value={field.label} onChange={(label) => patch({ label })} />
                    {field.type !== "checkbox" && <TextInput label="Placeholder" value={field.placeholder ?? ""} onChange={(placeholder) => patch({ placeholder })} />}
                    <TextInput label="Help text (shown under the field)" value={field.help ?? ""} onChange={(help) => patch({ help })} />
                    {!field.core && (
                        <Select label="Field type" data={TYPE_OPTIONS} value={field.type} onChange={(t) => t && patch({ type: t as FieldType, options: CHOICE_TYPES.includes(t as FieldType) ? field.options ?? [] : undefined })} />
                    )}
                    {CHOICE_TYPES.includes(field.type) && <OptionsEditor options={field.options ?? []} onChange={(options) => patch({ options })} />}
                    <div className="flex flex-wrap gap-x-6 gap-y-2">
                        <Switch label="Required" checked={field.required} disabled={field.locked} onChange={(required) => patch({ required })} />
                        <Switch label="Shown on the form" checked={field.enabled} disabled={field.locked} onChange={(enabled) => patch({ enabled })} />
                        <Switch label="Half width" checked={!!field.half} onChange={(half) => patch({ half })} />
                    </div>
                    {field.locked && <p className="text-xs" style={{ color: "var(--text-muted)" }}>This field is always required by the system, so it can't be hidden or made optional.</p>}
                </div>
            )}
        </li>
    );
}

/** Drag-free form builder for one public form (`formdef/<formKey>` row): add,
 * remove, reorder and edit fields, plus consent text, notification recipients
 * and the auto-reply email. The backend validates every submission against
 * this same definition. */
export function FormBuilderEditor({ token, formKey, title, description }: { token: string; formKey: string; title: string; description?: string }) {
    const notifications = useNotifications();
    const { isLoading, find, mutate } = useSiteContentAdmin(token);
    const row = find("formdef", formKey);
    const [draft, setDraft] = useState<FormDef | null>(null);
    const [saving, setSaving] = useState(false);
    const [newType, setNewType] = useState<FieldType>("text");

    const def: FormDef | null = draft ?? (row?.payload as FormDef | undefined) ?? null;
    const dirty = draft !== null;
    const update = (next: FormDef) => setDraft(next);

    const addField = () => {
        if (!def) return;
        const taken = new Set(def.fields.map((f) => f.key));
        const base = `custom${def.fields.filter((f) => !f.core).length + 1}`;
        let key = base;
        for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
        const field: FieldDef = {
            key, type: newType, label: "New question", required: false, enabled: true,
            options: CHOICE_TYPES.includes(newType) ? [{ value: "option1", label: "Option 1" }] : undefined,
        };
        update({ ...def, fields: [...def.fields, field] });
    };

    const handleSave = async () => {
        if (!def) return;
        const problems: string[] = [];
        def.fields.forEach((f) => {
            if (!f.label.trim()) problems.push("Every field needs a label.");
            if (CHOICE_TYPES.includes(f.type) && (f.options ?? []).some((o) => !o.label.trim() || !o.value.trim())) problems.push(`"${f.label}" has an empty choice.`);
        });
        def.recipients.forEach((r) => { if (!EMAIL_RE.test(r)) problems.push(`"${r}" is not a valid email.`); });
        if (def.autoReply.enabled && (!def.autoReply.subject.trim() || !def.autoReply.body.trim())) problems.push("Auto-reply needs a subject and a message.");
        if (problems.length) {
            notifications.show({ title: "Fix before saving", message: Array.from(new Set(problems)).join(" "), color: "yellow" });
            return;
        }
        // Non-core keys are stable ids: derive from the label once, when still auto-named.
        const fields = def.fields.map((f) => (!f.core && /^custom\d+(_\d+)?$/.test(f.key) && f.label.trim() ? { ...f, key: uniqueKey(slug(f.label), def.fields, f) } : f));
        setSaving(true);
        try {
            await saveSection(token, row, "formdef", formKey, { payload: { ...def, fields } });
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
                    <Check size={14} className="mr-1" />Save
                </Button>
            </header>

            {isLoading ? (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>
            ) : !def ? (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    Not seeded yet - the site is using its built-in form. Run <code>bun run scripts/seedLandingConfig.ts</code> in services to make it editable here.
                </p>
            ) : (
                <div className="flex flex-col gap-5">
                    <div>
                        <p className="text-sm font-bold mb-2" style={{ color: "var(--text-primary)" }}>Fields</p>
                        <ul className="flex flex-col gap-2">
                            {def.fields.map((f, i) => (
                                <FieldRow
                                    key={f.key}
                                    field={f}
                                    index={i}
                                    total={def.fields.length}
                                    onChange={(nf) => update({ ...def, fields: def.fields.map((x, j) => (j === i ? nf : x)) })}
                                    onMove={(to) => update({ ...def, fields: move(def.fields, i, to) })}
                                    onRemove={() => update({ ...def, fields: def.fields.filter((_, j) => j !== i) })}
                                />
                            ))}
                        </ul>
                        <div className="mt-3 flex flex-wrap items-end gap-2">
                            <div className="w-56">
                                <Select label="Add a question" data={TYPE_OPTIONS} value={newType} onChange={(t) => t && setNewType(t as FieldType)} />
                            </div>
                            <Button size="sm" variant="outline" onClick={addField}><Plus size={14} className="mr-1" />Add field</Button>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Consent</p>
                        <Textarea label="Consent text (leave empty for no checkbox)" minRows={2} value={def.consentText} onChange={(consentText) => update({ ...def, consentText })} />
                        <Switch label="Visitor must tick the consent box" checked={def.consentRequired} onChange={(consentRequired) => update({ ...def, consentRequired })} />
                    </div>

                    <div className="flex flex-col gap-3">
                        <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Notifications</p>
                        <TagsInput label="Notify these emails on every submission" placeholder="Type an email and press Enter" value={def.recipients} onChange={(recipients) => update({ ...def, recipients })} />
                    </div>

                    <div className="flex flex-col gap-3">
                        <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>Confirmation email to the submitter</p>
                        <Switch label="Send an automatic reply" checked={def.autoReply.enabled} onChange={(enabled) => update({ ...def, autoReply: { ...def.autoReply, enabled } })} />
                        {def.autoReply.enabled && (
                            <>
                                <TextInput label="Subject" value={def.autoReply.subject} onChange={(subject) => update({ ...def, autoReply: { ...def.autoReply, subject } })} />
                                <Textarea label="Message" minRows={5} value={def.autoReply.body} onChange={(body) => update({ ...def, autoReply: { ...def.autoReply, body } })} />
                                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                                    Placeholders: {"{{name}}"}, {"{{email}}"}, {"{{form}}"}, {"{{answers}}"} (all answers as a list), or any field key such as {"{{" + (def.fields[0]?.key ?? "fieldKey") + "}}"}.
                                    It is only sent when the submitter gave an email address.
                                </p>
                            </>
                        )}
                    </div>
                </div>
            )}
        </section>
    );
}

function uniqueKey(base: string, fields: FieldDef[], self: FieldDef): string {
    const taken = new Set(fields.filter((f) => f !== self).map((f) => f.key));
    let key = base;
    for (let n = 2; taken.has(key); n++) key = `${base}${n}`;
    return key;
}
