"use client";
// Identical in teach, class and admin: change all three.
import { useState, type ReactNode } from "react";
import { checkField } from "@/lib/fieldCheck";
import { Button } from "./Button";
import { NumberInput, Select, Switch, Textarea, TextInput } from "./FormFields";
import { Modal } from "./Modal";

export type FormValues = Record<string, any>;
export interface FormField {
    name: string; label: string;
    type?: "text" | "tel" | "email" | "date" | "month" | "number" | "textarea" | "select" | "switch";
    required?: boolean; options?: { value: string; label: string }[]; placeholder?: string; description?: string;
    /** Shares a row with the next field on wide screens. */
    half?: boolean;
    min?: number; max?: number; maxLength?: number;
    /** Only asked, and only checked, when this is true. */
    when?: (values: FormValues) => boolean;
}

/** Add or edit one record: draws the fields, checks them in plain words, and stays open if saving failed. */
export function RecordForm({ title, fields, initial = {}, saveLabel = "Save", check, onSave, onClose, children }: {
    title: string; fields: FormField[]; initial?: FormValues; saveLabel?: string;
    /** Rules that need two fields. Returns messages by field name. */
    check?: (values: FormValues) => Record<string, string | undefined>;
    /** Resolves to true once saved. */
    onSave: (values: FormValues) => Promise<boolean>;
    onClose: () => void; children?: ReactNode;
}) {
    const [values, setValues] = useState<FormValues>(initial);
    const [errors, setErrors] = useState<Record<string, string | undefined>>({});
    const [saving, setSaving] = useState(false);
    const shown = fields.filter((f) => !f.when || f.when(values));
    const set = (name: string, value: unknown) => { setValues((v) => ({ ...v, [name]: value })); setErrors((e) => ({ ...e, [name]: undefined })); };

    const submit = async () => {
        const found: Record<string, string | undefined> = {};
        for (const f of shown) {
            if (f.type === "switch") continue;
            const value = values[f.name];
            found[f.name] = checkField(value, { label: f.label, required: f.required, type: f.type, min: f.min, max: f.max })
                ?? (f.maxLength && String(value ?? "").trim().length > f.maxLength ? `Keep this to ${f.maxLength} characters. It has ${String(value).trim().length}.` : undefined);
        }
        for (const [name, message] of Object.entries(check?.(values) ?? {})) found[name] ??= message;
        setErrors(found);
        if (Object.values(found).some(Boolean)) return;
        setSaving(true);
        try { if (await onSave(values)) onClose(); } finally { setSaving(false); }
    };

    return (
        <Modal opened onClose={onClose} title={title} size="md">
            <form noValidate onSubmit={(e) => { e.preventDefault(); if (!saving) submit(); }} className="flex flex-col gap-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {shown.map((f) => {
                        const span = f.half ? "min-w-0" : "min-w-0 sm:col-span-2";
                        const value = values[f.name], error = errors[f.name];
                        if (f.type === "select") return <Select key={f.name} className={span} label={f.label} description={f.description} required={f.required} clearable={!f.required} data={f.options ?? []} value={value ?? null} onChange={(v) => set(f.name, v)} error={error} />;
                        if (f.type === "switch") return <Switch key={f.name} className={span} label={f.label} description={f.description} checked={!!value} onChange={(v) => set(f.name, v)} />;
                        if (f.type === "number") return <NumberInput key={f.name} className={span} label={f.label} description={f.description} required={f.required} min={f.min} max={f.max} value={value ?? ""} onChange={(v) => set(f.name, v)} error={error} />;
                        if (f.type === "textarea") return <Textarea key={f.name} className={span} label={f.required ? `${f.label} *` : f.label} placeholder={f.placeholder} value={value ?? ""} onChange={(v) => set(f.name, v)} error={error} />;
                        return <TextInput key={f.name} className={span} label={f.label} type={f.type ?? "text"} description={f.description} placeholder={f.placeholder} required={f.required} value={value ?? ""} onChange={(v) => set(f.name, v)} error={error} />;
                    })}
                </div>
                {children}
                <div className="screen-actions"><Button type="button" variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>{saveLabel}</Button></div>
            </form>
        </Modal>
    );
}
