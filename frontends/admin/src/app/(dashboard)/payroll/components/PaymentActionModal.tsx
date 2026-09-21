"use client";
import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, NumberInput, Textarea } from "@/components/ui/FormFields";
import { Chip, TEACHER_PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { Upload1, FileText } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import type { TeacherPayment } from "./PaymentRow";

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
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [approvedAmount, setApprovedAmount] = useState<number | "">(payment?.approvedAmount ?? payment?.requestedAmount ?? "");
    const [adminNotes, setAdminNotes] = useState(payment?.adminNotes || "");
    const [rejectReason, setRejectReason] = useState("");
    const [proofPath, setProofPath] = useState<string | null>(null);
    const [proofPreviewName, setProofPreviewName] = useState<string | null>(null);
    const [transactionId, setTransactionId] = useState("");
    const [busy, setBusy] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!payment) return null;

    const uploadProof = async (file: File | null) => {
        if (!file) return;
        setBusy("uploading");
        try {
            const urlData = await apiFetch("/admin/teacher-payments/proof/upload-url", token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload proof");
            setProofPath(urlData.path);
            setProofPreviewName(file.name);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to upload proof." });
        } finally {
            setBusy(null);
        }
    };

    const approve = async () => {
        setBusy("approve");
        try {
            const res = await apiFetch(`/admin/teacher-payments/${payment.id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ approvedAmount: approvedAmount === "" ? undefined : Number(approvedAmount), adminNotes: adminNotes.trim() || undefined, approve: true }),
            });
            if (!res.success) throw new Error(res.error || "Failed to approve payment");
            notifications.show({ color: "teal", message: "Payment approved." });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally {
            setBusy(null);
        }
    };

    const reject = async () => {
        setBusy("reject");
        try {
            const res = await apiFetch(`/admin/teacher-payments/${payment.id}/reject`, token, {
                method: "POST",
                body: JSON.stringify({ reason: rejectReason.trim() || undefined }),
            });
            if (!res.success) throw new Error(res.error || "Failed to reject payment");
            notifications.show({ color: "red", message: "Payment rejected." });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally {
            setBusy(null);
        }
    };

    const markPaid = async () => {
        if (!proofPath || !transactionId.trim()) {
            notifications.show({ color: "red", message: "Upload a proof and enter the bank/UPI transaction id first." });
            return;
        }
        setBusy("pay");
        try {
            const res = await apiFetch(`/admin/teacher-payments/${payment.id}/pay`, token, {
                method: "POST",
                body: JSON.stringify({ proofUrl: proofPath, transactionId: transactionId.trim(), notes: adminNotes.trim() || undefined }),
            });
            if (!res.success) throw new Error(res.error || "Failed to mark payment paid");
            notifications.show({ color: "teal", message: "Marked as paid." });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message });
        } finally {
            setBusy(null);
        }
    };

    return (
        <Modal opened={!!payment} onClose={onClose} title={payment.teacherName || payment.teacherEmail || "Payment"} size="md">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={TEACHER_PAYMENT_STATUS_TONE[payment.status] ?? "neutral"}>{payment.status}</Chip>
                    <span className="text-xs" style={{ color: c.textMuted }}>{payment.batchName}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <p className="text-xs" style={{ color: c.textMuted }}>Requested amount</p>
                        <p className="font-normal">₹{payment.requestedAmount.toLocaleString("en-IN")}</p>
                    </div>
                    <div>
                        <p className="text-xs" style={{ color: c.textMuted }}>Period</p>
                        <p className="font-normal">{new Date(payment.periodStart).toLocaleDateString()} – {new Date(payment.periodEnd).toLocaleDateString()}</p>
                    </div>
                </div>

                {(payment.status === "requested" || payment.status === "approved") && (
                    <>
                        <NumberInput label="Approved amount (₹)" min={1} value={approvedAmount} onChange={setApprovedAmount} />
                        <Textarea label="Admin notes (optional)" minRows={2} value={adminNotes} onChange={setAdminNotes} placeholder="e.g. Reduced for 2 missed classes" />
                    </>
                )}

                {payment.status === "requested" && (
                    <Textarea label="Rejection reason (only needed to reject)" minRows={2} value={rejectReason} onChange={setRejectReason} placeholder="Why is this being rejected?" />
                )}

                {payment.status === "approved" && (
                    <div className="flex flex-col gap-2 pt-1 border-t" style={{ borderColor: c.border }}>
                        <p className="text-xs font-semibold" style={{ color: c.textPrimary }}>Mark as paid</p>
                        <div className="flex items-center gap-3">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp,application/pdf"
                                className="hidden"
                                onChange={(e) => uploadProof(e.target.files?.[0] || null)}
                            />
                            <Button variant="outline" size="xs" loading={busy === "uploading"} leftSection={<Upload1 size={14} />} onClick={() => fileInputRef.current?.click()}>
                                {proofPreviewName ? "Replace proof" : "Upload transfer proof"}
                            </Button>
                            {proofPreviewName && (
                                <span className="inline-flex items-center gap-1 text-xs" style={{ color: c.textMuted }}>
                                    <FileText size={13} /> {proofPreviewName}
                                </span>
                            )}
                        </div>
                        <TextInput label="Bank/UPI transaction id" value={transactionId} onChange={setTransactionId} placeholder="e.g. UPI ref, NEFT UTR" />
                    </div>
                )}

                {payment.status === "paid" && (
                    <div className="rounded-lg p-3 bg-emerald-600 text-white text-sm">
                        Paid {payment.paidAt ? new Date(payment.paidAt).toLocaleDateString() : ""} · ref {payment.transactionId}
                        {payment.proofUrl && (
                            <a href={payment.proofUrl} target="_blank" rel="noreferrer" className="block underline mt-1">View proof</a>
                        )}
                    </div>
                )}

                {payment.status === "rejected" && payment.rejectionReason && (
                    <div className="rounded-lg p-3 bg-rose-600 text-white text-sm">Rejected: {payment.rejectionReason}</div>
                )}

                {(payment.status === "requested" || payment.status === "approved") && (
                    <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
                        {payment.status === "requested" && (
                            <Button variant="outline" color="red" loading={busy === "reject"} onClick={reject}>Reject</Button>
                        )}
                        {payment.status === "requested" && (
                            <Button color="primary" loading={busy === "approve"} onClick={approve}>Approve</Button>
                        )}
                        {payment.status === "approved" && (
                            <Button color="primary" loading={busy === "pay"} onClick={markPaid}>Mark paid</Button>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}
