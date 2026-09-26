"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { MultiSelect, Select, TextInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Plus } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { useAdmin } from "@/modules/admin/AdminContext";

export type OptionType = "subject" | "grade" | "board" | "language";

const fetcher = ([url, token]: [string, string]) => apiFetch(url, token || "");

// Fetches the shared, DB-backed dropdown list for a given option type (subject/grade/
// board/language) and lets an admin type a brand-new value - on save it's persisted via
// find-or-create so it shows up for every other admin/landing dropdown from then on.
//
// One shared /options/all call, not one /options/:type request per dropdown -
// a batch-create/bundle form renders several of these at once, which used to
// fire that many concurrent requests at scheduling-service. Every
// useOptionNames call uses the same SWR key, so SWR dedupes them into one
// request no matter how many dropdowns are on screen.
export function useOptionNames(type: OptionType) {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, mutate } = useSWR(['/options/all', token], fetcher);
    const names: string[] = (data?.options?.[type] || []).map((o: any) => o.name);

    const ensureOption = async (name: string) => {
        const trimmed = name.trim();
        if (!trimmed || names.includes(trimmed)) return;
        try {
            await apiFetch(`/admin/options/${type}`, token, {
                method: "POST",
                body: JSON.stringify({ name: trimmed }),
            });
            mutate();
        } catch {
            // best-effort - the option will still be usable locally for this selection
        }
    };

    return { names, ensureOption, mutate };
}

export function OptionMultiSelect({
    type,
    label,
    value,
    onChange,
    required,
}: {
    type: OptionType;
    label: string;
    value: string[];
    onChange: (v: string[]) => void;
    required?: boolean;
}) {
    const { names, ensureOption } = useOptionNames(type);
    const options = useMemo(() => names.map((n) => ({ value: n, label: n })), [names]);
    const [newName, setNewName] = useState("");
    const [adding, setAdding] = useState(false);

    const handleAdd = async () => {
        const trimmed = newName.trim();
        if (!trimmed) return;
        setAdding(true);
        try {
            await ensureOption(trimmed);
            if (!value.includes(trimmed)) onChange([...value, trimmed]);
            setNewName("");
        } finally {
            setAdding(false);
        }
    };

    const removeValue = (v: string) => onChange(value.filter((x) => x !== v));

    return (
        <div className="flex flex-col gap-2">
            <MultiSelect
                label={label}
                required={required}
                data={options}
                value={value}
                searchable
                onChange={onChange}
                placeholder={`Select ${label.toLowerCase()}`}
            />
            {value.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label={`Selected ${label.toLowerCase()}`}>
                    {value.map((v) => (
                        <li key={v} className="inline-flex items-center gap-1 rounded-full bg-[#11224E] py-0.5 pl-2.5 pr-1 text-xs font-medium text-white">
                            {v}
                            <button
                                type="button"
                                onClick={() => removeValue(v)}
                                aria-label={`Remove ${v}`}
                                className="rounded-full px-1.5 hover:bg-white/20"
                            >
                                x
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <div
                className="flex items-end gap-2 border-t border-slate-200 pt-2 dark:border-slate-800"
                onKeyDownCapture={(e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        handleAdd();
                    }
                }}
            >
                <TextInput
                    label={`Not listed? Add a new ${label.toLowerCase().replace(/s$/, "")}`}
                    value={newName}
                    onChange={setNewName}
                    className="flex-1"
                />
                <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={handleAdd}
                    loading={adding}
                    disabled={!newName.trim()}
                    leftSection={<Plus size={14} />}
                >
                    Add
                </Button>
            </div>
        </div>
    );
}

export function OptionSelect({
    type,
    label,
    value,
    onChange,
    required,
    placeholder,
}: {
    type: OptionType;
    label: string;
    value: string;
    onChange: (v: string) => void;
    required?: boolean;
    placeholder?: string;
}) {
    const { names } = useOptionNames(type);

    return (
        <Select
            label={label}
            required={required}
            data={names}
            value={value}
            onChange={(v) => onChange(v || "")}
            placeholder={placeholder || `Select ${label.toLowerCase()}`}
        />
    );
}
