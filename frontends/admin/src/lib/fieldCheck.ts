/** Plain-language checks shown under a field once it has been left. The server checks again. */
export interface FieldRules { label?: string; required?: boolean; type?: string; min?: number; max?: number }

export function checkField(value: string | number | null | undefined, { label = "", required, type, min, max }: FieldRules): string | undefined {
    const text = String(value ?? "").trim();
    const name = label.replace(/\s*\((optional|required)\)\s*$/i, "").trim() || "This field";
    if (!text) return required ? `${name} is required.` : undefined;
    if (type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) return "Enter a full email address, like name@example.com.";
    if (type === "tel" && !/^\+?\d{10,13}$/.test(text.replace(/[\s()-]/g, ""))) return "Enter a phone number with at least 10 digits.";
    if (type === "url" && !/^https?:\/\/\S+\.\S+/.test(text)) return "Enter a full link, starting with https://.";
    if (/\bIFSC\b/i.test(label) && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(text)) return "An IFSC has 11 characters, like SBIN0001234.";
    if (/\bPIN ?code\b/i.test(label) && !/^[1-9]\d{5}$/.test(text)) return "A PIN code has 6 digits.";
    if (type === "number") {
        const n = Number(text);
        if (!Number.isFinite(n)) return "Enter a number.";
        if (min !== undefined && n < min) return `${name} must be at least ${min.toLocaleString("en-IN")}.`;
        if (max !== undefined && n > max) return `${name} must be at most ${max.toLocaleString("en-IN")}.`;
    }
}
