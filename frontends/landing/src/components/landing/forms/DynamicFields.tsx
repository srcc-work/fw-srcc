"use client";

import { User2, Envelope1, Phone, Paperclip2 } from "@tailgrids/icons";
import { Input } from "@/components/ui/Input";
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectIndicator,
    SelectContent,
    SelectItem,
} from "@/components/tailgrids/core/select";
import type { FormDefConfig, FormFieldDef } from "@/lib/pageConfig";
import { activeFields, type FormValue, type FormValues } from "@/lib/formEngine";

const LABEL = "block text-xs font-semibold uppercase text-slate-600 mb-1.5";
const ICON = "w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2";

function iconFor(f: FormFieldDef) {
    if (f.type === "email") return <Envelope1 className={ICON} />;
    if (f.type === "tel") return <Phone className={ICON} />;
    if (f.type === "text" && /name/i.test(f.key)) return <User2 className={ICON} />;
    return null;
}

function Field({ field, value, onChange }: { field: FormFieldDef; value: FormValue; onChange: (v: FormValue) => void }) {
    const inputId = `field-${field.key}`;
    const label = (
        <label className={LABEL} htmlFor={inputId}>
            {field.label}
            {field.required ? " *" : ""}
        </label>
    );
    const help = field.help ? <p className="text-[11px] text-slate-400 mt-1">{field.help}</p> : null;
    const options = field.options ?? [];

    if (field.type === "textarea") {
        return (
            <div>
                {label}
                <textarea
                    id={inputId}
                    value={typeof value === "string" ? value : ""}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={field.placeholder}
                    rows={4}
                    className="w-full rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-[#11224E] placeholder:text-slate-400 focus:outline-none focus:border-[#F87B1B] focus:ring-2 focus:ring-[#F87B1B]/20 resize-none"
                />
                {help}
            </div>
        );
    }

    if (field.type === "select") {
        return (
            <div>
                {label}
                <Select
                    value={typeof value === "string" && value ? value : undefined}
                    onChange={(v: any) => onChange(v ? String(v) : "")}
                    aria-label={field.label}
                    placeholder={field.placeholder || "Select an option"}
                >
                    <SelectTrigger className="w-full rounded-md px-4 py-3">
                        <SelectValue />
                        <SelectIndicator />
                    </SelectTrigger>
                    <SelectContent>
                        {options.map((o) => (
                            <SelectItem key={o.value} id={o.value}>
                                {o.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {help}
            </div>
        );
    }

    if (field.type === "multiselect") {
        const selected = Array.isArray(value) ? value : [];
        return (
            <div>
                <p className={LABEL}>
                    {field.label}
                    {field.required ? " *" : ""}
                </p>
                <div role="group" aria-label={field.label} className="flex flex-wrap gap-2">
                    {options.map((o) => {
                        const active = selected.includes(o.value);
                        return (
                            <button
                                type="button"
                                key={o.value}
                                aria-pressed={active}
                                onClick={() => onChange(active ? selected.filter((x) => x !== o.value) : [...selected, o.value])}
                                className={`px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors ${
                                    active ? "bg-[#11224E] text-white border-[#11224E]" : "bg-white text-slate-600 border-slate-200 hover:border-[#11224E]/40"
                                }`}
                            >
                                {o.label}
                            </button>
                        );
                    })}
                </div>
                {help}
            </div>
        );
    }

    if (field.type === "checkbox") {
        return (
            <div>
                <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#11224E]" />
                    <span>
                        {field.label}
                        {field.required ? " *" : ""}
                    </span>
                </label>
                {help}
            </div>
        );
    }

    if (field.type === "file") {
        const file = value instanceof File ? value : null;
        return (
            <div>
                {label}
                <label className="flex items-center gap-2.5 rounded-md border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 cursor-pointer hover:border-[#F87B1B]">
                    <Paperclip2 className="w-4 h-4 shrink-0" />
                    {file ? file.name : "Choose a file"}
                    <input id={inputId} type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => onChange(e.target.files?.[0] || null)} />
                </label>
                {help}
            </div>
        );
    }

    const icon = iconFor(field);
    return (
        <div>
            {label}
            <div className="relative">
                {icon}
                <Input
                    id={inputId}
                    type={field.type === "number" ? "number" : field.type}
                    min={field.type === "number" ? 0 : undefined}
                    value={typeof value === "string" ? value : ""}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={field.placeholder}
                    className={icon ? "pl-10" : undefined}
                />
            </div>
            {help}
        </div>
    );
}

/** Renders a form definition's enabled fields in order. Consecutive `half`
 * fields share a row on wider screens. Purely presentational: value state and
 * submission live in the owning form. */
export function DynamicFields({
    def,
    values,
    onChange,
    consent,
    onConsentChange,
}: {
    def: FormDefConfig;
    values: FormValues;
    onChange: (key: string, v: FormValue) => void;
    consent: boolean;
    onConsentChange: (v: boolean) => void;
}) {
    const fields = activeFields(def);
    const rows: FormFieldDef[][] = [];
    for (const f of fields) {
        const last = rows[rows.length - 1];
        if (f.half && last && last.length === 1 && last[0].half) last.push(f);
        else rows.push([f]);
    }
    return (
        <>
            {rows.map((row) => (
                <div key={row.map((f) => f.key).join("|")} className={row.length > 1 ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : undefined}>
                    {row.map((f) => (
                        <Field key={f.key} field={f} value={values[f.key] ?? null} onChange={(v) => onChange(f.key, v)} />
                    ))}
                </div>
            ))}
            {def.consentText && (
                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                    <input type="checkbox" checked={consent} onChange={(e) => onConsentChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#11224E]" />
                    <span>
                        {def.consentText}
                        {def.consentRequired ? " *" : ""}
                    </span>
                </label>
            )}
        </>
    );
}
