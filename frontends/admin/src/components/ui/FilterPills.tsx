"use client";

import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";

export interface FilterPillOption {
    value: string;
    label: string;
    /** Optional count shown after the label. */
    count?: number;
}

/**
 * Single-select status filter as a row of pills with live counts - used in
 * a `ManagementTable` toolbar in place of a status dropdown when the set of
 * states is small and worth seeing at a glance.
 */
export function FilterPills({ options, value, onChange }: { options: FilterPillOption[]; value: string; onChange: (v: string) => void }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <div role="tablist" className="flex items-center gap-1.5 flex-wrap">
            {options.map((o) => {
                const active = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onChange(o.value)}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors"
                        style={{
                            backgroundColor: active ? colors.primary : "transparent",
                            color: active ? "#FFFFFF" : c.textMuted,
                            border: `1px solid ${active ? colors.primary : c.border}`,
                        }}
                    >
                        {o.label}
                        {typeof o.count === "number" && <span className="tabular-nums opacity-80">{o.count}</span>}
                    </button>
                );
            })}
        </div>
    );
}
