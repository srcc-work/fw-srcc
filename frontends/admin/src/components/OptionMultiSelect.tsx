"use client";
import { useState } from "react";
import useSWR from "swr";
import { MultiSelect, Select, TextInput, ActionIcon, Group } from "@mantine/core";
import { IconPlus } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { useAdmin } from "@/modules/admin/AdminContext";

export type OptionType = "subject" | "grade" | "board" | "language";

const fetcher = ([url, token]: [string, string]) => apiFetch(url, token || "");

// Fetches the shared, DB-backed dropdown list for a given option type (subject/grade/
// board/language) and lets an admin type a brand-new value — on save it's persisted via
// find-or-create so it shows up for every other admin/landing dropdown from then on.
//
// One shared /options/all call, not one /options/:type request per dropdown —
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
            // best-effort — the option will still be usable locally for this selection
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

    return (
        <div>
            <MultiSelect
                label={label}
                required={required}
                data={names}
                value={value}
                searchable
                onChange={onChange}
                placeholder={`Select ${label.toLowerCase()}`}
                hidePickedOptions
            />
            <Group gap="xs" mt={6}>
                <TextInput
                    size="xs"
                    placeholder={`New ${label.toLowerCase().replace(/s$/, "")}...`}
                    value={newName}
                    onChange={(e) => setNewName(e.currentTarget.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAdd())}
                    style={{ flex: 1 }}
                />
                <ActionIcon size="lg" variant="light" loading={adding} onClick={handleAdd} disabled={!newName.trim()}>
                    <IconPlus size={14} />
                </ActionIcon>
            </Group>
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
            searchable
            onChange={(v) => onChange(v || "")}
            placeholder={placeholder || `Select ${label.toLowerCase()}`}
        />
    );
}
