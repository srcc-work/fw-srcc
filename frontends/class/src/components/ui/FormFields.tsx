"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Close, Search1, Check } from "@tailgrids/icons";
import { colors } from "@/theme/tokens";
import { checkField } from "@/lib/fieldCheck";
import { VoiceTyping } from "@/components/ui/VoiceTyping";
import { Input as TgInput } from "@/components/tailgrids/core/input";
import { TextArea as TgTextArea } from "@/components/tailgrids/core/text-area";
import { Checkbox as TgCheckbox } from "@/components/tailgrids/core/checkbox";
import { Toggle as TgToggle } from "@/components/tailgrids/core/toggle";
import {
    Select as TgSelectRoot,
    SelectTrigger as TgSelectTrigger,
    SelectValue as TgSelectValue,
    SelectIndicator as TgSelectIndicator,
    SelectContent as TgSelectContent,
    SelectItem as TgSelectItem,
} from "@/components/tailgrids/core/select";

/** Says what is wrong with a field once the person has left it. An error the page passes in wins. */
function useFieldCheck(value: string | number | null | undefined, rules: { label?: string; required?: boolean; type?: string; min?: number; max?: number }, error?: string) {
    const [left, setLeft] = useState(false);
    return { problem: error ?? (left ? checkField(value, rules) : undefined), leave: () => setLeft(true) };
}

// Real TailGrid Input/TextArea/Checkbox/Toggle/Select (react-aria-components
// + cva, tokens recolored in globals.css) power TextInput/Textarea/Checkbox/
// Switch/Select below - Select is an adapter translating this file's
// data:[]/value:string|null/onChange contract to/from TailGrid's own
// items/selectedKey shape so every call site stays unchanged (same pattern
// `admin` already uses, see docs/stitch-ui-checklist.md 2026-09-22 entry -
// supersedes this file's own 2026-09-15 "deliberately deferred" note, which
// assumed a full call-site rewrite was needed; it wasn't).
// NumberInput/MultiSelect/TagsInput/DateInput/SegmentedControl still stay on
// native/custom controls restyled with the same token classes.

function FieldLabel({ label, required, htmlFor }: { label?: string; required?: boolean; htmlFor?: string }) {
    if (!label) return null;
    return (
        <label htmlFor={htmlFor} className="block text-[13px] font-medium mb-1.5 text-slate-600 dark:text-slate-300">
            {label}
            {required && <span style={{ color: colors.danger }}> *</span>}
        </label>
    );
}

function FieldError({ error }: { error?: string }) {
    if (!error) return null;
    return <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>;
}

function FieldDescription({ description }: { description?: string }) {
    if (!description) return null;
    return <p className="text-xs mb-1.5 text-text-100">{description}</p>;
}

export interface TextInputProps {
    label?: string;
    placeholder?: string;
    description?: string;
    required?: boolean;
    value: string;
    onChange?: (value: string) => void;
    error?: string;
    leftSection?: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
    type?: string;
    readOnly?: boolean;
    disabled?: boolean;
}

export function TextInput({ label, placeholder, description, required, value, onChange, error, leftSection, className = "", style, type = "text", readOnly, disabled }: TextInputProps) {
    const id = useId();
    const { problem, leave } = useFieldCheck(value, { label, required, type }, error);
    return (
        <div className={className} style={style}>
            <FieldLabel label={label} required={required} htmlFor={id} />
            <FieldDescription description={description} />
            <div className="relative">
                {leftSection && (
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-100">
                        {leftSection}
                    </div>
                )}
                <TgInput
                    id={id}
                    type={type}
                    value={value}
                    placeholder={placeholder}
                    onChange={(e) => onChange?.(e.target.value)}
                    readOnly={readOnly}
                    disabled={disabled}
                    onBlur={leave}
                    aria-invalid={!!problem}
                    state={problem ? "error" : "default"}
                    className={leftSection ? "pl-9 w-full" : "w-full"}
                />
            </div>
            <FieldError error={problem} />
        </div>
    );
}

export interface NumberInputProps {
    label?: string;
    description?: string;
    required?: boolean;
    min?: number;
    max?: number;
    value: number | "";
    onChange(value: number | ""): void;
    error?: string;
    className?: string;
    disabled?: boolean;
}

export function NumberInput({ label, description, required, min, max, value, onChange, error, className = "", disabled }: NumberInputProps) {
    const id = useId();
    const { problem, leave } = useFieldCheck(value, { label, required, type: "number", min, max }, error);
    return (
        <div className={className}>
            <FieldLabel label={label} required={required} htmlFor={id} />
            <FieldDescription description={description} />
            <TgInput
                id={id}
                type="number"
                value={value}
                min={min}
                max={max}
                disabled={disabled}
                onBlur={leave}
                aria-invalid={!!problem}
                state={problem ? "error" : "default"}
                onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
                className="w-full"
            />
            <FieldError error={problem} />
        </div>
    );
}

export interface TextareaProps {
    label?: string;
    placeholder?: string;
    minRows?: number;
    value: string;
    onChange: (value: string) => void;
    onBlur?: () => void;
    error?: string;
    className?: string;
}

export function Textarea({ label, placeholder, minRows = 3, value, onChange, onBlur, error, className = "" }: TextareaProps) {
    const id = useId();
    return (
        <div className={className}>
            <div className="flex items-end justify-between gap-2">
                <FieldLabel label={label} htmlFor={id} />
                <VoiceTyping value={value} onChange={onChange} />
            </div>
            <TgTextArea
                id={id}
                value={value}
                placeholder={placeholder}
                rows={minRows}
                onChange={(e) => onChange(e.target.value)}
                onBlur={onBlur}
                state={error ? "error" : "default"}
                className="w-full resize-y"
            />
            <FieldError error={error} />
        </div>
    );
}

export interface SelectProps {
    label?: string;
    placeholder?: string;
    description?: string;
    required?: boolean;
    data: string[] | { label: string; value: string }[];
    value: string | null;
    onChange(value: string | null): void;
    clearable?: boolean;
    disabled?: boolean;
    error?: string;
    className?: string;
    style?: React.CSSProperties;
}

/** Real TailGrid Select (react-aria-components Select/ListBox), translating
 * this file's data:[]/value:string|null/onChange contract to/from TailGrid's
 * own items/selectedKey shape so every call site stays unchanged. */
export function Select({ label, placeholder, description, required, data, value, onChange, clearable, disabled, error, className = "", style }: SelectProps) {
    const options = data.map((d) => (typeof d === "string" ? { label: d, value: d } : d));
    return (
        <div className={className} style={style}>
            <FieldLabel label={label} required={required} />
            <FieldDescription description={description} />
            <div className="relative">
                <TgSelectRoot
                    value={(value ?? null) as any}
                    onChange={(key) => onChange(key == null ? null : String(key))}
                    isDisabled={disabled}
                    placeholder={placeholder ?? "Select..."}
                    aria-label={label || placeholder || "Select"}
                >
                    <TgSelectTrigger className={clearable && value ? "w-full pr-9" : "w-full"} isInvalid={!!error}>
                        <TgSelectValue />
                        <TgSelectIndicator />
                    </TgSelectTrigger>
                    <TgSelectContent>
                        {options.map((o) => (
                            <TgSelectItem key={o.value} id={o.value}>{o.label}</TgSelectItem>
                        ))}
                    </TgSelectContent>
                </TgSelectRoot>
                {clearable && value && (
                    <button
                        type="button"
                        onClick={() => onChange(null)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-text-100 z-10"
                        aria-label="Clear"
                    >
                        <Close size={14} />
                    </button>
                )}
            </div>
            <FieldError error={error} />
        </div>
    );
}

export interface SwitchProps {
    label?: string;
    description?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    className?: string;
    disabled?: boolean;
}

export function Switch({ label, description, checked, onChange, className = "", disabled = false }: SwitchProps) {
    return (
        <div className={className}>
            <TgToggle
                size="sm"
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
                label={label}
            />
            {description && <p className="text-xs mt-0.5 ml-11 text-text-100">{description}</p>}
        </div>
    );
}

export interface SegmentedControlProps {
    data: { label: string; value: string }[];
    value: string;
    onChange: (value: string) => void;
    fullWidth?: boolean;
    className?: string;
}

export function SegmentedControl({ data, value, onChange, fullWidth, className = "" }: SegmentedControlProps) {
    return (
        <div className={`inline-flex p-1 rounded-lg gap-1 bg-background-soft-50 ${fullWidth ? "w-full" : ""} ${className}`}>
            {data.map((d) => {
                const active = d.value === value;
                return (
                    <button
                        key={d.value}
                        type="button"
                        onClick={() => onChange(d.value)}
                        className={`text-sm font-medium rounded-md px-3 py-1.5 transition-colors ${fullWidth ? "flex-1" : ""} ${active ? "bg-[#11224E] text-white dark:bg-[#F87B1B]" : "text-text-100"}`}
                    >
                        {d.label}
                    </button>
                );
            })}
        </div>
    );
}

export interface TagsInputProps {
    label?: string;
    placeholder?: string;
    required?: boolean;
    value: string[];
    onChange: (value: string[]) => void;
    error?: string;
    className?: string;
}

export function TagsInput({ label, placeholder, required, value, onChange, error, className = "" }: TagsInputProps) {
    const id = useId();
    const [draft, setDraft] = useState("");

    const commit = () => {
        const v = draft.trim();
        if (v && !value.includes(v)) onChange([...value, v]);
        setDraft("");
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit();
        } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
            onChange(value.slice(0, -1));
        }
    };

    return (
        <div className={className}>
            <FieldLabel label={label} required={required} htmlFor={id} />
            <div
                className="flex flex-wrap items-center gap-1.5 rounded-lg px-2 py-1.5 min-h-[38px] bg-input-background border border-base-300"
                style={error ? { borderColor: colors.danger } : undefined}
            >
                {value.map((tag) => (
                    <span
                        key={tag}
                        className="inline-flex items-center gap-1 text-xs font-medium rounded-md px-2 py-1"
                        style={{ backgroundColor: colors.secondary, color: "#FFFFFF" }}
                    >
                        {tag}
                        <button type="button" onClick={() => onChange(value.filter((t) => t !== tag))} aria-label={`Remove ${tag}`}>
                            <Close size={12} />
                        </button>
                    </span>
                ))}
                <input
                    id={id}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onBlur={commit}
                    placeholder={value.length === 0 ? placeholder : ""}
                    className="flex-1 min-w-[100px] outline-none bg-transparent text-sm text-title-50"
                />
            </div>
            <FieldError error={error} />
        </div>
    );
}

export interface CheckboxProps {
    label?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    size?: "xs" | "sm" | "md";
    className?: string;
}

export function Checkbox({ label, checked, onChange, size = "sm", className = "" }: CheckboxProps) {
    return (
        <label className={`inline-flex items-center gap-2 cursor-pointer select-none ${className}`}>
            <TgCheckbox
                size={size === "xs" ? "sm" : size}
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
            />
            {label && <span className="text-sm text-title-50">{label}</span>}
        </label>
    );
}

export interface TabItem {
    value: string;
    label: string;
    icon?: React.ReactNode;
}

export interface TabsProps {
    value: string;
    onChange: (value: string) => void;
    items: TabItem[];
    className?: string;
}

/** Plain underline-style tab strip - TailGrid's own tab component isn't in
 * this MCP's core/forms/overlay/feedback/data-display categories; kept
 * bespoke, restyled onto the shared border-base token. */
export function Tabs({ value, onChange, items, className = "" }: TabsProps) {
    return (
        <div role="tablist" className={`no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto border-b border-base-200 ${className}`}>
            {items.map((item) => {
                const active = item.value === value;
                return (
                    <button
                        key={item.value}
                        type="button"
                        onClick={() => onChange(item.value)}
                        role="tab"
                        aria-selected={active}
                        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-[3px] px-3.5 py-2.5 text-sm transition-colors ${active ? "border-[#F87B1B] font-semibold text-[#11224E] dark:text-white" : "border-transparent font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}
                    >
                        {item.icon}
                        {item.label}
                    </button>
                );
            })}
        </div>
    );
}

export function Divider({ label }: { label?: string }) {
    if (!label) return <hr className="border-base-200" />;
    return (
        <div className="flex items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide shrink-0 text-text-100">{label}</span>
            <hr className="flex-1 border-base-200" />
        </div>
    );
}

export interface MultiSelectOption {
    label: string;
    value: string;
}

export interface MultiSelectProps {
    label?: string;
    description?: string;
    placeholder?: string;
    required?: boolean;
    data: MultiSelectOption[];
    value: string[];
    onChange: (value: string[]) => void;
    searchable?: boolean;
    error?: string;
    className?: string;
}

export function MultiSelect({ label, description, placeholder, required, data, value, onChange, searchable, error, className = "" }: MultiSelectProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function onDocClick(e: MouseEvent) {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
        }
        document.addEventListener("mousedown", onDocClick);
        return () => document.removeEventListener("mousedown", onDocClick);
    }, []);

    const byValue = new Map(data.map((d) => [d.value, d]));
    const filtered = searchable && query.trim()
        ? data.filter((d) => d.label.toLowerCase().includes(query.trim().toLowerCase()))
        : data;

    const toggle = (v: string) => {
        onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
    };

    return (
        <div className={className} ref={rootRef} style={{ position: "relative" }}>
            <FieldLabel label={label} required={required} />
            <FieldDescription description={description} />
            <div
                onClick={() => setOpen((o) => !o)}
                className="w-full rounded-lg px-2.5 py-1.5 min-h-[38px] flex flex-wrap items-center gap-1.5 cursor-pointer bg-input-background border border-base-300"
                style={error ? { borderColor: colors.danger } : undefined}
            >
                {value.length === 0 && (
                    <span className="text-sm px-0.5 text-input-placeholder-text">{placeholder ?? "Select..."}</span>
                )}
                {value.map((v) => {
                    const opt = byValue.get(v);
                    return (
                        <span
                            key={v}
                            className="inline-flex items-center gap-1 text-xs font-medium rounded-md px-2 py-1 max-w-full"
                            style={{ backgroundColor: colors.secondary, color: "#FFFFFF" }}
                        >
                            <span className="truncate max-w-[220px]">{opt?.label ?? v}</span>
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); toggle(v); }}
                                aria-label={`Remove ${opt?.label ?? v}`}
                            >
                                <Close size={12} />
                            </button>
                        </span>
                    );
                })}
            </div>
            {open && (
                <div className="absolute z-50 mt-1 w-full rounded-lg shadow-lg overflow-hidden bg-dropdown-background border border-base-100">
                    {searchable && (
                        <div className="p-2 border-b border-base-100">
                            <div className="relative">
                                <Search1 size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-100" />
                                <input
                                    autoFocus
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Search..."
                                    className="w-full rounded-md pl-7 pr-2 py-1.5 text-sm outline-none bg-transparent text-title-50"
                                />
                            </div>
                        </div>
                    )}
                    <div className="max-h-56 overflow-y-auto py-1">
                        {filtered.length === 0 && (
                            <p className="text-xs px-3 py-2 text-text-100">No matches</p>
                        )}
                        {filtered.map((opt) => {
                            const selected = value.includes(opt.value);
                            return (
                                <div
                                    key={opt.value}
                                    onClick={() => toggle(opt.value)}
                                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-dropdown-hover-background text-title-50"
                                >
                                    <span className="truncate">{opt.label}</span>
                                    {selected && <Check size={14} style={{ color: colors.secondary, flexShrink: 0 }} />}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
            <FieldError error={error} />
        </div>
    );
}

export interface DateInputProps {
    label?: string;
    description?: string;
    placeholder?: string;
    required?: boolean;
    value: Date | null;
    onChange: (value: Date | null) => void;
    minDate?: Date;
    disabled?: boolean;
    error?: string;
    className?: string;
}

function toDateInputValue(d: Date | null): string {
    if (!d) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

export function DateInput({ label, description, required, value, onChange, minDate, disabled, error, className = "" }: DateInputProps) {
    const id = useId();
    return (
        <div className={className}>
            <FieldLabel label={label} required={required} htmlFor={id} />
            <FieldDescription description={description} />
            <TgInput
                id={id}
                type="date"
                value={toDateInputValue(value)}
                min={minDate ? toDateInputValue(minDate) : undefined}
                onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T00:00:00`) : null)}
                disabled={disabled}
                state={error ? "error" : "default"}
                className="w-full"
            />
            <FieldError error={error} />
        </div>
    );
}

export interface DateTimeInputProps {
    label?: string;
    description?: string;
    placeholder?: string;
    value: Date | null;
    onChange: (value: Date | null) => void;
    clearable?: boolean;
    error?: string;
    className?: string;
}

function toDateTimeInputValue(d: Date | null): string {
    if (!d) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const h = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${y}-${m}-${day}T${h}:${min}`;
}

export function DateTimeInput({ label, description, placeholder, value, onChange, clearable, error, className = "" }: DateTimeInputProps) {
    const id = useId();
    return (
        <div className={className}>
            <FieldLabel label={label} htmlFor={id} />
            <FieldDescription description={description} />
            <div className="relative">
                <TgInput
                    id={id}
                    type="datetime-local"
                    value={toDateTimeInputValue(value)}
                    placeholder={placeholder}
                    onChange={(e) => onChange(e.target.value ? new Date(e.target.value) : null)}
                    state={error ? "error" : "default"}
                    className="w-full"
                />
                {clearable && value && (
                    <button
                        type="button"
                        onClick={() => onChange(null)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-100"
                        aria-label="Clear"
                    >
                        <Close size={14} />
                    </button>
                )}
            </div>
            <FieldError error={error} />
        </div>
    );
}
