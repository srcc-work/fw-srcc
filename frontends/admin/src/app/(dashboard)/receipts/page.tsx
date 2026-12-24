"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { Plus } from "@tailgrids/icons";
import { ManagementTable } from "@/components/ManagementTable";
import { ReceiptPrint, paymentModeLabel, type Receipt } from "@/components/ReceiptPrint";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { NumberInput, Select, Tabs, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { fmtDate, inr, isoToday } from "@/lib/format";

function DeductionModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const { data } = useAdminData("/admin/batch-form-data");
    const { run, busy } = useAdminAction();
    const [studentId, setStudent] = useState<string | null>(null);
    const [amount, setAmount] = useState<number | "">("");
    const [reason, setReason] = useState("");
    const save = async () => { if (await run("POST", "/admin/fee-credits", { studentId, amount, reason }, "Deduction added.")) { onSaved(); onClose(); } };
    return (
        <Modal opened onClose={onClose} title="Add fee deduction" size="sm">
            <div className="flex flex-col gap-4">
                <Select label="Student" placeholder="Choose a student" data={(data?.students ?? []).map((s: any) => ({ value: s.id, label: `${s.fullName} (${s.email})` }))} value={studentId} onChange={setStudent} />
                <NumberInput label="Amount (₹)" min={1} value={amount} onChange={setAmount} />
                <TextInput label="Reason" placeholder="Sibling concession, merit scholarship..." value={reason} onChange={setReason} />
                <p className="text-xs text-[var(--text-muted)]">Taken off the next unpaid installments. Anything left over is kept for the student&apos;s next fee.</p>
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button loading={!!busy} disabled={!studentId || !amount || !reason.trim()} onClick={save}>Add deduction</Button></div>
            </div>
        </Modal>
    );
}

export default function ReceiptsPage() {
    const [tab, setTab] = useState("receipts");
    const { data, isLoading } = useAdminData("/admin/receipts");
    const { data: creditData, isLoading: creditsLoading, mutate } = useAdminData("/admin/fee-credits");
    const { run } = useAdminAction();
    const [printing, setPrinting] = useState<Receipt | null>(null);
    const [adding, setAdding] = useScreen("new-deduction", false);
    const receipts: Receipt[] = useMemo(() => data?.receipts ?? [], [data]);
    const today = isoToday();
    const sum = (rows: Receipt[]) => inr(rows.reduce((s, r) => s + r.amount, 0));
    const isToday = (r: Receipt) => new Date(r.issuedAt).toLocaleDateString("en-CA") === today;
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={tab} onChange={setTab} items={[{ value: "receipts", label: "Receipts" }, { value: "deductions", label: "Fee deductions" }]} />
                {tab === "deductions" && <Button leftSection={<Plus size={16} />} onClick={() => setAdding(true)}>Add deduction</Button>}
            </div>
            {tab === "receipts" ? (<>
                <StatStrip>
                    <StatCard label="Received today" value={sum(receipts.filter(isToday))} />
                    <StatCard label="Received this month" value={sum(receipts.filter((r) => new Date(r.issuedAt).toLocaleDateString("en-CA").slice(0, 7) === today.slice(0, 7)))} />
                    <StatCard label="Cash today" value={sum(receipts.filter((r) => isToday(r) && r.paymentMode === "CASH"))} />
                </StatStrip>
                <ManagementTable rows={receipts} isLoading={isLoading} getId={(r) => r.id} getSearchText={(r) => `${r.number} ${r.payerName} ${r.description} ${r.reference ?? ""}`} searchPlaceholder="Search by number, name or reference..." emptyMessage="Receipts appear here when a payment is received."
                    columns={[
                        { key: "n", label: "Receipt", render: (r) => <div><p className="font-semibold">{r.number}</p><p className="text-xs text-[var(--text-muted)]">{fmtDate(r.issuedAt)}</p></div> },
                        { key: "p", label: "Received from", render: (r) => r.payerName },
                        { key: "d", label: "For", render: (r) => <span className="line-clamp-2 max-w-[320px]">{r.description}</span> },
                        { key: "m", label: "Paid by", render: (r) => <div><p>{paymentModeLabel(r.paymentMode)}</p>{r.reference && <p className="text-xs text-[var(--text-muted)]">{r.reference}</p>}</div> },
                        { key: "a", label: "Amount", render: (r) => <span className="font-semibold tabular-nums">{inr(r.amount)}</span> },
                        { key: "x", label: "", render: (r) => <div className="flex justify-end"><Button size="sm" variant="outline" color="gray" onClick={() => setPrinting(r)}>Print</Button></div> },
                    ]} />
            </>) : (
                <ManagementTable rows={(creditData?.credits ?? []) as any[]} isLoading={creditsLoading} getId={(c) => c.id} getSearchText={(c) => `${c.studentName} ${c.reason}`} searchPlaceholder="Search students..." emptyMessage="No deductions yet."
                    columns={[
                        { key: "s", label: "Student", render: (c) => <span className="font-semibold">{c.studentName}</span> },
                        { key: "r", label: "Reason", render: (c) => <div className="flex items-center gap-2">{c.reason}{c.source === "REFERRAL" && <Chip tone="brand">Referral</Chip>}</div> },
                        { key: "a", label: "Amount", render: (c) => inr(c.amount) },
                        { key: "u", label: "Still to use", render: (c) => inr(c.remaining) },
                        { key: "d", label: "Added", render: (c) => fmtDate(c.createdAt) },
                        { key: "x", label: "", render: (c) => c.source !== "REFERRAL" && c.remaining === c.amount ? <div className="flex justify-end"><Button size="sm" variant="outline" color="red" onClick={async () => { if (await run("DELETE", `/admin/fee-credits/${c.id}`, undefined, "Deduction removed.")) mutate(); }}>Remove</Button></div> : null },
                    ]} />
            )}
            {adding && <DeductionModal onClose={() => setAdding(false)} onSaved={mutate} />}
            {printing && <ReceiptPrint receipt={printing} onDone={() => setPrinting(null)} />}
        </div>
    );
}
