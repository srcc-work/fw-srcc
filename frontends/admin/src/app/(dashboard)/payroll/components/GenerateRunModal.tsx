"use client";
import { useMemo, useState } from "react";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Last 12 months ending at currentPeriod ("YYYY-MM"), newest first, minus
// months that already have a run.
function periodOptions(currentPeriod: string, existing: Set<string>) {
    const [y, m] = currentPeriod.split("-").map(Number);
    const out: { value: string; label: string }[] = [];
    for (let i = 0; i < 12; i++) {
        const idx = m - 1 - i;
        const year = y + Math.floor(idx / 12);
        const month = ((idx % 12) + 12) % 12;
        const value = `${year}-${String(month + 1).padStart(2, "0")}`;
        if (!existing.has(value)) out.push({ value, label: `${MONTHS[month]} ${year}${i === 0 ? " (in progress)" : ""}` });
    }
    return out;
}

export function GenerateRunModal({
    opened, currentPeriod, existingPeriods, token, onClose, onCreated,
}: {
    opened: boolean;
    currentPeriod: string;
    existingPeriods: string[];
    token: string;
    onClose: () => void;
    onCreated: (runId: string) => void;
}) {
    const notifications = useNotifications();
    const options = useMemo(() => periodOptions(currentPeriod, new Set(existingPeriods)), [currentPeriod, existingPeriods]);
    const [period, setPeriod] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const selected = period ?? options[0]?.value ?? null;

    const generate = async () => {
        if (busy || !selected) return;
        setBusy(true);
        try {
            const res = await apiFetch("/admin/payroll/runs", token, { method: "POST", body: JSON.stringify({ period: selected }) });
            if (!res.success) throw new Error(res.error || "Failed to generate run");
            notifications.show({ color: "teal", message: "Draft payroll run generated." });
            onCreated(res.runId ?? res.run?.id);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally { setBusy(false); }
    };

    return (
        <Modal opened={opened} onClose={busy ? () => {} : onClose} title="Generate payroll run" size="sm" placement="drawer">
            <div className="flex flex-col gap-4">
                {options.length === 0 ? (
                    <p className="text-sm text-[var(--text-muted)]">Every recent month already has a run.</p>
                ) : (
                    <>
                        <Select label="Month" data={options} value={selected} onChange={(v) => setPeriod(v)} disabled={busy} />
                        <p className="text-sm text-[var(--text-muted)]">
                            Builds a draft payslip per teacher from completed classes (or their fixed salary). You can add bonuses,
                            incentives and deductions before finalizing.
                        </p>
                        {selected === currentPeriod && (
                            <p className="text-sm text-amber-700">This month isn&apos;t over yet. Earnings only count classes completed so far; use Recompute later in the month to refresh them.</p>
                        )}
                    </>
                )}
                <div className="flex justify-end gap-2">
                    <Button variant="outline" color="gray" onClick={onClose} disabled={busy}>Cancel</Button>
                    <Button loading={busy} disabled={!selected} onClick={generate}>Generate draft</Button>
                </div>
            </div>
        </Modal>
    );
}
