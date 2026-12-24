"use client";
import { useState } from "react";
import { PAYMENT_MODE_OPTIONS, type Receipt } from "@/components/ReceiptPrint";
import { Button } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/FormFields";
import { useAdminAction } from "@/hooks/useAdminApi";
import { inr } from "@/lib/format";
import type { FeeInstallmentRow } from "./FeePlanDetailModal";

/** Front-desk payment for the next unpaid installment; prints the receipt. */
export function CollectPayment({ installment, onCollected }: { installment: FeeInstallmentRow; onCollected: (r: Receipt | null) => void }) {
    const { run, busy } = useAdminAction();
    const [paymentMode, setMode] = useState("CASH");
    const [reference, setReference] = useState("");
    const collect = async () => {
        const res = await run("POST", `/admin/fee-installments/${installment.id}/collect`, { paymentMode, reference }, "Payment recorded.");
        if (res) onCollected(res.receipt);
    };
    return (
        <div className="rounded-xl border border-[var(--border)] p-4">
            <p className="mb-3 text-sm font-semibold">Collect installment {installment.installmentNumber} at the office</p>
            <div className="flex flex-wrap items-end gap-3">
                <Select label="Paid by" className="w-[150px]" data={PAYMENT_MODE_OPTIONS} value={paymentMode} onChange={(v) => setMode(v ?? "CASH")} />
                {paymentMode !== "CASH" && <TextInput label="Reference" className="w-[200px]" placeholder="UPI or cheque number" value={reference} onChange={setReference} />}
                <Button loading={!!busy} disabled={paymentMode !== "CASH" && !reference.trim()} onClick={collect}>Record {inr(installment.amount)}</Button>
            </div>
        </div>
    );
}
