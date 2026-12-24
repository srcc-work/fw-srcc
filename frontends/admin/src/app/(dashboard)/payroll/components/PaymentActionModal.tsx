"use client";
import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, NumberInput, Textarea } from "@/components/ui/FormFields";
import { Chip, TEACHER_PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { Upload1, FileText } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useProofUpload } from "./useProofUpload";
import type { TeacherPayment } from "./PaymentRow";

// Legacy (pre-payroll) payment request settlement. Mount with key={payment.id}
// so local form state is re-initialised per payment instead of leaking the
// previous payment's amount/notes/proof (the old version seeded useState from
// props once and went stale).
export function PaymentActionModal({
    payment,
    token,
    onClose,
    onUpdated,
}: {
    payment: TeacherPayment | null;
    token: string;
    onClose: () => void;
    onUpdated: () => void;
}) {
    const notifications = useNotifications();
    const [approvedAmount, setApprovedAmount] = useState<number | "">(payment?.approvedAmount ?? payment?.requestedAmount ?? "");
    const [adminNotes, setAdminNotes] = useState(payment?.adminNotes || "");
    const [rejectReason, setRejectReason] = useState("");
    const [transactionId, setTransactionId] = useState("");
    const [amountError, setAmountError] = useState<string | undefined>();
    const [busy, setBusy] = useState<string | null>(null);
    const proof = useProofUpload(token, "/admin/teacher-payments/proof/upload-url");
    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!payment) return null;
    const locked = busy !== null || proof.uploading;

    const submit = async (key: string, path: string, method: string, body: unknown, success: string, color: string) => {
        if (busy) return; // double-submit guard
        setBusy(key);
        try {
            const res = await apiFetch(path, token, { method, body: JSON.stringify(body) });
            if (!res.success) throw new Error(res.error || "Request failed");
            notifications.show({ color, message: success });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Something went wrong." });
        } finally {
            setBusy(null);
        }
    };

    const approve = () => {
        if (approvedAmount === "" || !Number.isFinite(approvedAmount) || approvedAmount <= 0) {
            setAmountError("Enter an amount above ₹0.");
            return;
        }
        if (approvedAmount > payment.requestedAmount) {
            setAmountError("Approved amount can't exceed the requested amount.");
            return;
        }
        setAmountError(undefined);
        return submit("approve", `/admin/teacher-payments/${payment.id}`, "PATCH",
            { approvedAmount: Math.round(approvedAmount), adminNotes: adminNotes.trim() || undefined, approve: true }, "Payment approved.", "teal");
    };

    const reject = () => submit("reject", `/admin/teacher-payments/${payment.id}/reject`, "POST",
        { reason: rejectReason.trim() || undefined }, "Payment rejected.", "red");

    const markPaid = () => {
        if (!proof.path || !transactionId.trim()) {
            notifications.show({ color: "red", message: "Upload a proof and enter the bank/UPI transaction id first." });
            return;
        }
        return submit("pay", `/admin/teacher-payments/${payment.id}/pay`, "POST",
            { proofUrl: proof.path, transactionId: transactionId.trim(), notes: adminNotes.trim() || undefined }, "Marked as paid.", "teal");
    };

    const open = payment.status === "requested" || payment.status === "approved";

    return (
        <Modal opened={!!payment} onClose={locked ? () => {} : onClose} title={payment.teacherName || payment.teacherEmail || "Payment"} size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={TEACHER_PAYMENT_STATUS_TONE[payment.status] ?? "neutral"}>{payment.status}</Chip>
                    <span className="text-xs text-[var(--text-muted)]">{payment.batchName}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <p className="text-xs text-[var(--text-muted)]">Requested amount</p>
                        <p>₹{payment.requestedAmount.toLocaleString("en-IN")}</p>
                    </div>
                    <div>
                        <p className="text-xs text-[var(--text-muted)]">Period</p>
                        <p>{new Date(payment.periodStart).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} – {new Date(payment.periodEnd).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                    </div>
                </div>

                {open && (
                    <>
                        <NumberInput label="Approved amount (₹)" min={1} value={approvedAmount} onChange={(v) => { setApprovedAmount(v); setAmountError(undefined); }} error={amountError} disabled={locked} />
                        <Textarea label="Admin notes (optional)" minRows={2} value={adminNotes} onChange={setAdminNotes} placeholder="e.g. Reduced for 2 missed classes" />
                    </>
                )}

                {payment.status === "requested" && (
                    <Textarea label="Rejection reason (only needed to reject)" minRows={2} value={rejectReason} onChange={setRejectReason} placeholder="Why is this being rejected?" />
                )}

                {payment.status === "approved" && (
                    <div className="flex flex-col gap-2 pt-3 border-t border-[var(--border)]">
                        <p className="text-xs font-semibold">Mark as paid</p>
                        <div className="flex items-center gap-3">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp,application/pdf"
                                className="hidden"
                                onChange={(e) => { proof.upload(e.target.files?.[0] || null); e.target.value = ""; }}
                            />
                            <Button variant="outline" size="xs" loading={proof.uploading} disabled={locked} leftSection={<Upload1 size={14} />} onClick={() => fileInputRef.current?.click()}>
                                {proof.fileName ? "Replace proof" : "Upload transfer proof"}
                            </Button>
                            {proof.fileName && (
                                <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]"><FileText size={13} /> {proof.fileName}</span>
                            )}
                        </div>
                        <TextInput label="Bank/UPI transaction id" value={transactionId} onChange={setTransactionId} placeholder="e.g. UPI ref, NEFT UTR" disabled={locked} />
                    </div>
                )}

                {payment.status === "paid" && (
                    <div className="rounded-lg p-3 bg-emerald-600 text-white text-sm">
                        Paid {payment.paidAt ? new Date(payment.paidAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""} · ref {payment.transactionId}
                        {payment.proofUrl && <a href={payment.proofUrl} target="_blank" rel="noreferrer" className="block underline mt-1">View proof</a>}
                    </div>
                )}

                {payment.status === "rejected" && payment.rejectionReason && (
                    <div className="rounded-lg p-3 bg-red-600 text-white text-sm">Rejected: {payment.rejectionReason}</div>
                )}

                {open && (
                    <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
                        {payment.status === "requested" && (
                            <Button variant="outline" color="red" loading={busy === "reject"} disabled={locked} onClick={reject}>Reject</Button>
                        )}
                        {payment.status === "requested" && (
                            <Button color="primary" loading={busy === "approve"} disabled={locked} onClick={approve}>Approve</Button>
                        )}
                        {payment.status === "approved" && (
                            <Button color="primary" loading={busy === "pay"} disabled={locked} onClick={markPaid}>Mark paid</Button>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}
