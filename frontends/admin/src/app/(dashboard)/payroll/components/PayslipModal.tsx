"use client";
import { useRef, useState } from "react";
import useSWR from "swr";
import { Upload1, FileText } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/FormFields";
import { Chip, PAYSLIP_STATUS_TONE } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { LineItemForm, type LineItemValues } from "./LineItemForm";
import { useProofUpload } from "./useProofUpload";
import { LINE_TYPE_LABEL, PAY_TYPE_LABEL, formatInr, type PayoutDetails, type Payslip, type PayslipLine } from "./types";

const payoutFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

function Row({ label, value, strong = false, tone }: { label: string; value: string; strong?: boolean; tone?: "minus" | "plus" }) {
    return (
        <div className={`flex items-center justify-between gap-4 text-sm ${strong ? "font-semibold pt-2 mt-1 border-t border-[var(--border)]" : ""}`}>
            <span className={strong ? "" : "text-[var(--text-muted)]"}>{label}</span>
            <span className={tone === "minus" ? "text-red-600" : undefined}>{tone === "minus" ? "− " : tone === "plus" ? "+ " : ""}{value}</span>
        </div>
    );
}

function PayoutDetailsCard({ payslipId, token }: { payslipId: string; token: string }) {
    const { data, isLoading } = useSWR([`/admin/payroll/payslips/${payslipId}/payout-details`, token], payoutFetcher);
    if (isLoading) return <p className="text-xs text-[var(--text-muted)]">Loading payout details...</p>;
    if (!data?.success) return <p className="text-sm text-red-600">{data?.error || "Payout details unavailable."}</p>;
    const d: PayoutDetails = data.details;
    return (
        <div className="rounded-xl border border-[var(--border)] p-3 text-sm grid grid-cols-2 gap-x-4 gap-y-1.5">
            <span className="text-[var(--text-muted)]">Account holder</span><span>{d.accountHolderName}</span>
            {d.payoutMethod === "bank" ? (
                <>
                    <span className="text-[var(--text-muted)]">Account number</span><span className="font-mono">{d.accountNumber}</span>
                    <span className="text-[var(--text-muted)]">IFSC</span><span className="font-mono">{d.ifsc}</span>
                    {d.bankName && <><span className="text-[var(--text-muted)]">Bank</span><span>{[d.bankName, d.branchName].filter(Boolean).join(", ")}</span></>}
                    {d.accountType && <><span className="text-[var(--text-muted)]">Account type</span><span className="capitalize">{d.accountType}</span></>}
                </>
            ) : (
                <>
                    <span className="text-[var(--text-muted)]">UPI ID</span><span className="font-mono">{d.vpa}</span>
                </>
            )}
            {d.contact && (<><span className="text-[var(--text-muted)]">Contact</span><span>{d.contact}</span></>)}
        </div>
    );
}

export function PayslipModal({
    payslip, periodLabel, token, onClose, onChanged,
}: {
    payslip: Payslip | null;
    periodLabel: string;
    token: string;
    onClose: () => void;
    onChanged: () => Promise<unknown>;
}) {
    const notifications = useNotifications();
    const [busy, setBusy] = useState<string | null>(null);
    const [addingLine, setAddingLine] = useState(false);
    const [editingLine, setEditingLine] = useState<PayslipLine | null>(null);
    const [transactionId, setTransactionId] = useState("");
    const [payNotes, setPayNotes] = useState("");
    const proof = useProofUpload(token, "/admin/payroll/proof/upload-url");
    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!payslip) return null;
    const editable = payslip.status === "DRAFT";
    const locked = busy !== null;

    // One guarded runner for every mutation: blocks concurrent actions,
    // surfaces the API error verbatim, and refetches the run before the
    // caller's follow-up UI change so the modal never shows stale totals.
    const run = async (key: string, path: string, method: string, body: unknown | undefined, success: string, after?: () => void) => {
        if (busy) return false;
        setBusy(key);
        try {
            const res = await apiFetch(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });
            if (!res.success) throw new Error(res.error || "Request failed");
            await onChanged();
            if (success) notifications.show({ color: "teal", message: success });
            after?.();
            return true;
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Something went wrong." });
            return false;
        } finally {
            setBusy(null);
        }
    };

    const base = `/admin/payroll/payslips/${payslip.id}`;
    const addLine = async (v: LineItemValues) => { await run("add", `${base}/lines`, "POST", v, "Line added.", () => setAddingLine(false)); };
    const saveLine = async (v: LineItemValues) => { if (editingLine) await run("edit", `${base}/lines/${editingLine.id}`, "PATCH", v, "Line updated.", () => setEditingLine(null)); };
    const deleteLine = (l: PayslipLine) => run(`del-${l.id}`, `${base}/lines/${l.id}`, "DELETE", undefined, "Line removed.");
    const removePayslip = async () => { await run("remove", base, "DELETE", undefined, "Removed from run.", onClose); };

    const markPaid = async () => {
        if (!proof.path) { notifications.show({ color: "red", message: "Upload the transfer proof first." }); return; }
        if (!transactionId.trim()) { notifications.show({ color: "red", message: "Enter the bank/UPI transaction id." }); return; }
        await run("pay", `${base}/pay`, "POST", { proofUrl: proof.path, transactionId: transactionId.trim(), notes: payNotes.trim() || undefined }, "Marked as paid.", () => {
            proof.reset(); setTransactionId(""); setPayNotes("");
        });
    };

    const sortedLines = [...payslip.lines].sort((a, b) => a.type.localeCompare(b.type));

    return (
        <Modal opened={!!payslip} onClose={locked ? () => {} : onClose} title={payslip.teacherName || payslip.teacherEmail || "Payslip"} size="lg" placement="drawer">
            <div className="flex flex-col gap-5">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={PAYSLIP_STATUS_TONE[payslip.status] ?? "neutral"}>{payslip.status === "FINALIZED" ? "AWAITING PAYMENT" : payslip.status}</Chip>
                    <span className="text-sm text-[var(--text-muted)]">{periodLabel} · {PAY_TYPE_LABEL[payslip.payType]}</span>
                </div>

                <section className="flex flex-col gap-2">
                    <p className="text-sm font-semibold">Earnings</p>
                    <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]">
                        {payslip.payType === "SALARIED" || payslip.payType === "SESSION" ? (
                            <div className="px-4 py-3 flex items-center justify-between text-sm">
                                <span>{payslip.payType === "SESSION" ? "Fixed amount for the session" : "Fixed monthly salary"}</span>
                                <span className="font-medium">{formatInr(payslip.baseSalary)}</span>
                            </div>
                        ) : payslip.classBreakdown.length === 0 ? (
                            <p className="px-4 py-3 text-sm text-[var(--text-muted)]">No completed classes in this period.</p>
                        ) : (
                            payslip.classBreakdown.map((b) => (
                                <div key={b.batchId ?? b.batchName} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                                    <span className="min-w-0 truncate">{b.batchName}</span>
                                    <span className="text-[var(--text-muted)] shrink-0">{payslip.payType === "PERCENTAGE" ? `${b.rate}% of fees received` : `${b.classes} × ${formatInr(b.rate)}`}</span>
                                    <span className="font-medium shrink-0 w-24 text-right">{formatInr(b.amount)}</span>
                                </div>
                            ))
                        )}
                    </div>
                    {(payslip.payType === "SALARIED" || payslip.payType === "SESSION") && payslip.classesCompleted > 0 && (
                        <p className="text-xs text-[var(--text-muted)]">{payslip.classesCompleted} completed class{payslip.classesCompleted === 1 ? "" : "es"} in this period, included in the amount.</p>
                    )}
                </section>

                <section className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">Bonuses, incentives and deductions</p>
                        {editable && !addingLine && !editingLine && (
                            <Button size="xs" variant="outline" disabled={locked} onClick={() => setAddingLine(true)}>Add line</Button>
                        )}
                    </div>
                    {sortedLines.length === 0 && !addingLine && <p className="text-sm text-[var(--text-muted)]">None added.</p>}
                    {sortedLines.map((l) =>
                        editingLine?.id === l.id ? (
                            <LineItemForm key={l.id} initial={l} onSubmit={saveLine} onCancel={() => setEditingLine(null)} />
                        ) : (
                            <div key={l.id} className="rounded-xl border border-[var(--border)] px-4 py-2.5 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium truncate">{l.label} <span className="text-xs font-normal text-[var(--text-muted)]">· {LINE_TYPE_LABEL[l.type]}</span></p>
                                    {l.reason && <p className="text-xs text-[var(--text-muted)] truncate">{l.reason}</p>}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <span className={`text-sm font-medium ${l.type === "DEDUCTION" ? "text-red-600" : ""}`}>{l.type === "DEDUCTION" ? "− " : "+ "}{formatInr(l.amount)}</span>
                                    {editable && l.sourceKey && <span className="text-xs text-[var(--text-muted)]">Automatic</span>}
                                    {editable && !l.sourceKey && (
                                        <>
                                            <Button size="xs" variant="outline" color="gray" disabled={locked} onClick={() => { setAddingLine(false); setEditingLine(l); }}>Edit</Button>
                                            <Button size="xs" variant="outline" color="red" loading={busy === `del-${l.id}`} disabled={locked} onClick={() => deleteLine(l)}>Remove</Button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ),
                    )}
                    {addingLine && <LineItemForm onSubmit={addLine} onCancel={() => setAddingLine(false)} />}
                </section>

                <section className="rounded-xl border border-[var(--border)] p-4 flex flex-col gap-1.5">
                    <Row label="Earnings" value={formatInr(payslip.earningsAmount)} />
                    {payslip.bonusTotal > 0 && <Row label="Bonuses" value={formatInr(payslip.bonusTotal)} tone="plus" />}
                    {payslip.incentiveTotal > 0 && <Row label="Incentives" value={formatInr(payslip.incentiveTotal)} tone="plus" />}
                    {payslip.deductionTotal > 0 && <Row label="Deductions" value={formatInr(payslip.deductionTotal)} tone="minus" />}
                    <Row label="Net pay" value={formatInr(payslip.netAmount)} strong />
                    {payslip.netAmount <= 0 && editable && (
                        <p className="text-xs text-red-600 pt-1">Net pay must be above ₹0 before the run can be finalized.</p>
                    )}
                </section>

                {payslip.status === "FINALIZED" && (
                    <section className="flex flex-col gap-3">
                        <p className="text-sm font-semibold">Mark as paid</p>
                        <p className="text-xs text-[var(--text-muted)]">Transfer {formatInr(payslip.netAmount)} to the account below from your bank/UPI, then record the reference and a screenshot.</p>
                        <PayoutDetailsCard payslipId={payslip.id} token={token} />
                        <div className="flex items-center gap-3">
                            <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={(e) => { proof.upload(e.target.files?.[0] || null); e.target.value = ""; }} />
                            <Button variant="outline" size="xs" loading={proof.uploading} disabled={locked} leftSection={<Upload1 size={14} />} onClick={() => fileInputRef.current?.click()}>
                                {proof.fileName ? "Replace proof" : "Upload transfer proof"}
                            </Button>
                            {proof.fileName && <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]"><FileText size={13} /> {proof.fileName}</span>}
                        </div>
                        <TextInput label="Bank/UPI transaction id" placeholder="e.g. UPI ref, NEFT UTR" value={transactionId} onChange={setTransactionId} disabled={locked} />
                        <TextInput label="Notes (optional)" value={payNotes} onChange={setPayNotes} disabled={locked} />
                        <div className="flex justify-end">
                            <Button loading={busy === "pay"} disabled={locked || proof.uploading} onClick={markPaid}>Mark paid</Button>
                        </div>
                    </section>
                )}

                {payslip.status === "PAID" && (
                    <div className="rounded-xl bg-emerald-600 text-white text-sm p-3">
                        Paid {payslip.paidAt ? new Date(payslip.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""} · ref {payslip.transactionId}
                        {payslip.paidNotes && <span className="block opacity-90 mt-0.5">{payslip.paidNotes}</span>}
                        {payslip.proofUrl && <a href={payslip.proofUrl} target="_blank" rel="noreferrer" className="block underline mt-1">View proof</a>}
                    </div>
                )}

                {editable && (
                    <div className="flex justify-end">
                        <Button variant="outline" color="red" size="sm" loading={busy === "remove"} disabled={locked} onClick={removePayslip}>Remove from run</Button>
                    </div>
                )}
            </div>
        </Modal>
    );
}
