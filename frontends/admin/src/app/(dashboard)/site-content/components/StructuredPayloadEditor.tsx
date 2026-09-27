"use client";

import { Plus, Trash1, ChevronUp, ChevronDown } from "@tailgrids/icons";
import { TextInput, Textarea, NumberInput, Switch } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";

/** Friendly editor for an arbitrary JSON payload: strings/numbers/booleans get
 * real inputs, string arrays become add/remove/reorder lists, object arrays
 * become repeatable cards (new items clone the first item's shape), nested
 * objects become labelled groups. Replaces hand-editing raw JSON for every
 * content/config section, whatever its shape. */

export type Labels = Record<string, string>;

function humanize(key: string, labels?: Labels): string {
    if (labels?.[key]) return labels[key];
    const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ");
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function blankLike(sample: any): any {
    if (typeof sample === "string") return "";
    if (typeof sample === "number") return 0;
    if (typeof sample === "boolean") return false;
    if (Array.isArray(sample)) return [];
    if (sample && typeof sample === "object") {
        return Object.fromEntries(
            Object.entries(sample).map(([k, v]) => [k, typeof v === "boolean" && /^(visible|enabled)$/.test(k) ? true : blankLike(v)]),
        );
    }
    return "";
}

function move<T>(list: T[], from: number, to: number): T[] {
    if (to < 0 || to >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            disabled={disabled}
            className={`flex items-center justify-center w-7 h-7 rounded-md border transition-colors disabled:opacity-30 ${
                danger ? "text-red-600 border-red-600/40 hover:bg-red-600 hover:text-white" : "hover:bg-[var(--surface)]"
            }`}
            style={danger ? undefined : { borderColor: "var(--border)", color: "var(--text-primary)" }}
        >
            {children}
        </button>
    );
}

function StringList({ label, items, onChange }: { label: string; items: string[]; onChange: (v: string[]) => void }) {
    return (
        <div>
            <p className="text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>{label}</p>
            <div className="flex flex-col gap-2">
                {items.map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                        <span className="w-5 text-xs tabular-nums text-right" style={{ color: "var(--text-muted)" }}>{i + 1}</span>
                        <TextInput className="flex-1" value={item} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />
                        <IconBtn label="Move up" disabled={i === 0} onClick={() => onChange(move(items, i, i - 1))}><ChevronUp size={14} /></IconBtn>
                        <IconBtn label="Move down" disabled={i === items.length - 1} onClick={() => onChange(move(items, i, i + 1))}><ChevronDown size={14} /></IconBtn>
                        <IconBtn label="Remove" danger onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash1 size={14} /></IconBtn>
                    </div>
                ))}
                <div>
                    <Button size="xs" variant="outline" onClick={() => onChange([...items, ""])}>
                        <Plus size={14} className="mr-1" />Add
                    </Button>
                </div>
            </div>
        </div>
    );
}

function ObjectList({ label, items, onChange, labels, depth, sample }: { label: string; items: Record<string, any>[]; onChange: (v: Record<string, any>[]) => void; labels?: Labels; depth: number; sample?: any }) {
    const shape = items[0] ?? (Array.isArray(sample) ? sample[0] : undefined);
    const titleOf = (it: Record<string, any>) => {
        const firstText = Object.values(it).find((v) => typeof v === "string" && v.trim());
        return typeof firstText === "string" ? firstText : "";
    };
    return (
        <div>
            <p className="text-sm font-medium mb-1.5" style={{ color: "var(--text-primary)" }}>{label}</p>
            <div className="flex flex-col gap-2">
                {items.map((item, i) => (
                    <div key={i} className="rounded-lg border p-3" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}>
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <p className="text-xs font-bold uppercase tracking-wide truncate" style={{ color: "var(--text-muted)" }}>
                                {String(i + 1).padStart(2, "0")} {titleOf(item) && `· ${titleOf(item).slice(0, 40)}`}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                                <IconBtn label="Move up" disabled={i === 0} onClick={() => onChange(move(items, i, i - 1))}><ChevronUp size={14} /></IconBtn>
                                <IconBtn label="Move down" disabled={i === items.length - 1} onClick={() => onChange(move(items, i, i + 1))}><ChevronDown size={14} /></IconBtn>
                                <IconBtn label="Remove" danger onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash1 size={14} /></IconBtn>
                            </div>
                        </div>
                        <ValueEditor value={item} sample={Array.isArray(sample) ? sample[0] : undefined} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} labels={labels} depth={depth + 1} />
                    </div>
                ))}
                <div>
                    <Button size="xs" variant="outline" onClick={() => onChange([...items, shape ? blankLike(shape) : {}])}>
                        <Plus size={14} className="mr-1" />Add item
                    </Button>
                </div>
            </div>
        </div>
    );
}

function FieldEditor({ name, value, onChange, labels, depth, sample }: { name: string; value: any; onChange: (v: any) => void; labels?: Labels; depth: number; sample?: any }) {
    const label = humanize(name, labels);
    if (typeof value === "boolean") return <Switch label={label} checked={value} onChange={onChange} />;
    if (typeof value === "number") return <NumberInput label={label} value={value} onChange={(v) => onChange(v === "" ? 0 : v)} />;
    if (Array.isArray(value)) {
        const isObj = (v: any) => v && typeof v === "object" && !Array.isArray(v);
        const isObjects = value.length > 0 ? value.every(isObj) : Array.isArray(sample) && isObj(sample[0]);
        return isObjects
            ? <ObjectList label={label} items={value} onChange={onChange} labels={labels} depth={depth} sample={sample} />
            : <StringList label={label} items={value.map(String)} onChange={onChange} />;
    }
    if (value && typeof value === "object") {
        return (
            <fieldset className="rounded-lg border p-3" style={{ borderColor: "var(--border)" }}>
                <legend className="px-1 text-xs font-bold uppercase tracking-wide" style={{ color: "var(--text-muted)" }}>{label}</legend>
                <ValueEditor value={value} sample={sample} onChange={onChange} labels={labels} depth={depth + 1} />
            </fieldset>
        );
    }
    const text = value == null ? "" : String(value);
    return text.length > 90 || text.includes("\n")
        ? <Textarea label={label} minRows={3} value={text} onChange={onChange} />
        : <TextInput label={label} value={text} onChange={onChange} />;
}

function ValueEditor({ value, onChange, labels, depth, sample }: { value: Record<string, any>; onChange: (v: any) => void; labels?: Labels; depth: number; sample?: any }) {
    return (
        <div className="flex flex-col gap-3">
            {Object.entries(value).map(([k, v]) => (
                <FieldEditor key={k} name={k} value={v} sample={sample?.[k]} labels={labels} depth={depth} onChange={(nv) => onChange({ ...value, [k]: nv })} />
            ))}
        </div>
    );
}

/** `sample` = the payload as first loaded: keeps object-list shape (and lets
 * "Add item" work) after the admin deletes every item. */
export function StructuredPayloadEditor({ value, onChange, labels, sample }: { value: any; onChange: (v: any) => void; labels?: Labels; sample?: any }) {
    if (Array.isArray(value)) {
        // Top-level array payloads (e.g. emergency-contacts) - edit as a list.
        return <FieldEditor name="items" value={value} sample={sample} onChange={onChange} labels={{ items: "Items", ...labels }} depth={0} />;
    }
    if (!value || typeof value !== "object") {
        return <p className="text-sm" style={{ color: "var(--text-muted)" }}>This section has no editable fields.</p>;
    }
    return <ValueEditor value={value} sample={sample} onChange={onChange} labels={labels} depth={0} />;
}
