"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { NumberInput, Select, TextInput, Textarea } from "@/components/ui/FormFields";
import { LINE_TYPE_LABEL, type LineType, type PayslipLine } from "./types";

export interface LineItemValues {
    type: LineType;
    label: string;
    amount: number;
    reason: string;
}

const TYPE_OPTIONS = (Object.keys(LINE_TYPE_LABEL) as LineType[]).map((t) => ({ value: t, label: LINE_TYPE_LABEL[t] }));

// Controlled add/edit form for one bonus/incentive/deduction line. Validates
// locally (the API re-validates) and keeps its own busy flag so a slow
// request can't be submitted twice.
export function LineItemForm({
    initial, onSubmit, onCancel,
}: {
    initial?: PayslipLine;
    onSubmit: (values: LineItemValues) => Promise<void>;
    onCancel: () => void;
}) {
    const [type, setType] = useState<LineType>(initial?.type ?? "BONUS");
    const [label, setLabel] = useState(initial?.label ?? "");
    const [amount, setAmount] = useState<number | "">(initial?.amount ?? "");
    const [reason, setReason] = useState(initial?.reason ?? "");
    const [errors, setErrors] = useState<{ label?: string; amount?: string }>({});
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        const next: typeof errors = {};
        if (!label.trim()) next.label = "Give this line a label.";
        else if (label.trim().length > 80) next.label = "Keep the label under 80 characters.";
        if (amount === "" || !Number.isFinite(amount) || amount <= 0) next.amount = "Enter an amount above ₹0.";
        setErrors(next);
        if (Object.keys(next).length > 0 || amount === "") return;
        setBusy(true);
        try {
            await onSubmit({ type, label: label.trim(), amount: Math.round(amount), reason: reason.trim() });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select label="Type" data={TYPE_OPTIONS} value={type} onChange={(v) => setType((v as LineType) || "BONUS")} disabled={busy} />
                <NumberInput label="Amount (₹)" min={1} value={amount} onChange={setAmount} error={errors.amount} disabled={busy} />
            </div>
            <TextInput label="Label" placeholder="e.g. Diwali bonus, Absent 2 days" value={label} onChange={setLabel} error={errors.label} disabled={busy} />
            <Textarea label="Reason (optional)" minRows={2} value={reason} onChange={setReason} />
            <div className="flex justify-end gap-2">
                <Button variant="outline" color="gray" size="sm" onClick={onCancel} disabled={busy}>Cancel</Button>
                <Button size="sm" loading={busy} onClick={submit}>{initial ? "Save line" : "Add line"}</Button>
            </div>
        </div>
    );
}
