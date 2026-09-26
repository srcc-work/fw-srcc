"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Wallet2 } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { NumberInput, Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface CreateFeePlanModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    onCreated: () => void;
}

// Ad-hoc fee plan - for a batch/student combo that didn't get one
// automatically (e.g. a student enrolled before this feature shipped, or a
// one-off adjustment). Student picker is scoped to the chosen batch's own
// roster (batches already carry their enrolled students, see getAllBatches),
// since a fee plan only ever makes sense for a student actually in that batch.
export function CreateFeePlanModal({ opened, onClose, token, onCreated }: CreateFeePlanModalProps) {
    const notifications = useNotifications();
    const { data } = useSWR(opened && token ? ["/admin/batches?limit=100", token] : null, swrFetcher);
    const batches: { id: string; name: string; students: { id: string; name: string; email: string }[] }[] = data?.batches || [];

    const [batchId, setBatchId] = useState<string | null>(null);
    const [studentId, setStudentId] = useState<string | null>(null);
    const [totalAmount, setTotalAmount] = useState<number | "">("");
    const [installmentCount, setInstallmentCount] = useState<number | "">(3);
    const [submitting, setSubmitting] = useState(false);

    const selectedBatch = useMemo(() => batches.find((b) => b.id === batchId) || null, [batches, batchId]);
    const studentOptions = useMemo(
        () => (selectedBatch?.students || []).map((s) => ({ value: s.id, label: `${s.name} (${s.email})` })),
        [selectedBatch],
    );

    const canSubmit = !!batchId && !!studentId && totalAmount !== "" && Number(totalAmount) > 0 && installmentCount !== "" && Number(installmentCount) > 0;

    const reset = () => {
        setBatchId(null); setStudentId(null); setTotalAmount(""); setInstallmentCount(3);
    };

    const handleSubmit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        try {
            const res = await apiFetch("/admin/fee-plans", token, {
                method: "POST",
                body: JSON.stringify({
                    batchId,
                    studentId,
                    totalAmount: Number(totalAmount),
                    installmentCount: Number(installmentCount),
                }),
            });
            if (!res.success) throw new Error(res.error || "Failed to create fee plan");
            notifications.show({ title: "Fee plan created", message: "The student can now choose Full/EMI from their Fees tab.", color: "teal" });
            reset();
            onCreated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Create Fee Plan" size="lg" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-start gap-2 rounded-lg p-3 text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200">
                    <Wallet2 size={16} className="shrink-0 mt-0.5" style={{ color: colors.primary }} />
                    Allocates a fee plan for one student in one batch. The student then picks Full payment or EMI
                    themselves from their Fees tab - this only sets the total and installment count.
                </div>

                <Select
                    label="Batch"
                    required
                    placeholder="Select a batch"
                    value={batchId}
                    onChange={(v) => { setBatchId(v); setStudentId(null); }}
                    data={batches.map((b) => ({ value: b.id, label: b.name }))}
                />
                <Select
                    label="Student"
                    required
                    placeholder={batchId ? "Select a student" : "Pick a batch first"}
                    disabled={!batchId}
                    value={studentId}
                    onChange={setStudentId}
                    data={studentOptions}
                />
                <div className="grid grid-cols-2 gap-3">
                    <NumberInput label="Total amount (₹)" required min={1} value={totalAmount} onChange={setTotalAmount} />
                    <NumberInput label="Max installments" required min={1} value={installmentCount} onChange={setInstallmentCount} />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                    <Button variant="outline" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button color="primary" loading={submitting} disabled={!canSubmit} onClick={handleSubmit}>
                        Create fee plan
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
