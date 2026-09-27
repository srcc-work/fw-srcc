import type { FormDefConfig, FormFieldDef } from "@/lib/pageConfig";

export type FormValue = string | string[] | boolean | File | null;
export type FormValues = Record<string, FormValue>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function activeFields(def: FormDefConfig): FormFieldDef[] {
    return def.fields.filter((f) => f.enabled !== false);
}

export function emptyValues(fields: FormFieldDef[]): FormValues {
    const out: FormValues = {};
    for (const f of fields) {
        out[f.key] = f.type === "multiselect" ? [] : f.type === "checkbox" ? false : f.type === "file" ? null : "";
    }
    return out;
}

function isEmpty(v: FormValue | undefined): boolean {
    if (v == null) return true;
    if (typeof v === "string") return !v.trim();
    if (Array.isArray(v)) return v.length === 0;
    if (typeof v === "boolean") return !v;
    return false;
}

/** Client-side mirror of the backend's validation (required + option
 * membership + email shape) so the visitor gets an immediate message; the
 * backend re-validates against the stored definition regardless. */
export function validateValues(def: FormDefConfig, values: FormValues, consent: boolean): string | null {
    for (const f of activeFields(def)) {
        const v = values[f.key];
        if (f.required && isEmpty(v)) return `${f.label} is required.`;
        if (isEmpty(v)) continue;
        if (f.type === "email" && !EMAIL_RE.test(String(v).trim())) return `${f.label} must be a valid email address.`;
    }
    if (def.consentRequired && !consent) return "Please accept the consent statement to continue.";
    return null;
}

/** Plain-JSON answers (files excluded) keyed by field key - the `answers`
 * object every public form submits alongside its legacy top-level fields. */
export function serializeAnswers(def: FormDefConfig, values: FormValues, consent: boolean): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const f of activeFields(def)) {
        if (f.type === "file") continue;
        const v = values[f.key];
        if (isEmpty(v)) continue;
        out[f.key] = typeof v === "string" ? v.trim() : v;
    }
    if (def.consentText) out.__consent = consent;
    return out;
}

export function textValue(values: FormValues, key: string): string {
    const v = values[key];
    return typeof v === "string" ? v.trim() : "";
}
