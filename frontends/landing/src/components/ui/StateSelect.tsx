"use client";

import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectIndicator,
    SelectContent,
    SelectItem,
} from "@/components/tailgrids/core/select";
import { INDIAN_STATES } from "@/lib/indianStates";

/** Optional State/UT dropdown shared by the register and apply-to-teach forms. */
export function StateSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    return (
        <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">State / UT</label>
            <Select
                value={value || undefined}
                onChange={(v: any) => onChange(v ? String(v) : "")}
                aria-label="State or Union Territory"
                placeholder="Select your state (optional)"
            >
                <SelectTrigger className="w-full rounded-md px-4 py-3">
                    <SelectValue />
                    <SelectIndicator />
                </SelectTrigger>
                <SelectContent>
                    {INDIAN_STATES.map((s) => (
                        <SelectItem key={s} id={s}>{s}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}
