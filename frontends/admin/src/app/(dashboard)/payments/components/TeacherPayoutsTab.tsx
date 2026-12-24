"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useRef, useState } from "react";
import useSWR from "swr";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Wallet2, ClockThree, CalendarTime, Check, Close, Send1, FileText, Upload1 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { NumberInput, TextInput, Textarea, Select } from "@/components/ui/FormFields";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { useNotifications } from "@/lib/toast";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface TeacherPaymentRow {
    id: string;
    teacherId: string;
    teacherName: string;
    teacherEmail: string;
    batchId: string | null;
    batchName: string;
    periodStart: string;
    periodEnd: string;
    classesCompleted: number;
    requestedAmount: number;
    approvedAmount: number | null;
    adminNotes: string | null;
    status: "requested" | "approved" | "paid" | "rejected" | "failed";
    requestedAt: string;
    paidAt: string | null;
    rejectionReason: string | null;
    // Signed URL (never a raw path - see storageUrl.ts) to the screenshot/
    // receipt attached as proof of the manual transfer.
    proofUrl: string | null;
    transactionId: string | null;
}

const STATUS_COLOR: Record<TeacherPaymentRow["status"], string> = {
    requested: "#CA8A04",
    approved: "#11224E",
    paid: colors.success,
    rejected: colors.danger,
    failed: colors.danger,
};

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
    return (
        <span className="inline-flex items-center text-xs font-semibold rounded-full px-2 py-0.5 shrink-0 text-white" style={{ backgroundColor: color }}>
            {children}
        </span>
    );
}

function DetailModal({ token, payment, onClose, onChanged }: { token: string; payment: TeacherPaymentRow; onClose: () => void; onChanged: () => void }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const { data: reportData, isLoading: reportLoading } = useSWR(
        [`/admin/teacher-payments/${payment.id}/report`, token],
        swrFetcher,
    );
    // Payouts are sent manually (bank transfer/UPI outside this app) - this
    // is the teacher's real, unmasked destination, fetched only here (every
    // other view of this data only ever sees maskedDetail).
    const { data: payoutDetailsData, isLoading: payoutDetailsLoading } = useSWR(
        payment.status === "approved" || payment.status === "failed"
            ? [`/admin/teacher-payments/${payment.id}/payout-details`, token]
            : null,
        swrFetcher,
    );
    const [approvedAmount, setApprovedAmount] = useState<number | "">(payment.approvedAmount ?? payment.requestedAmount);
    const [notes, setNotes] = useState(payment.adminNotes || "");
    const [saving, setSaving] = useState(false);
    const [rejecting, setRejecting] = useState(false);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [rejectReason, setRejectReason] = useState("");
    const [confirmPay, setConfirmPay] = useState(false);
    const [paying, setPaying] = useState(false);
    const [proofPath, setProofPath] = useState<string | null>(null);
    const [uploadingProof, setUploadingProof] = useState(false);
    const [payNotes, setPayNotes] = useState("");
    const [transactionId, setTransactionId] = useState("");
    const fileInputRef = useRef<HTMLInputElement>(null);

    const canEdit = payment.status === "requested" || payment.status === "approved";

    const uploadProof = async (file: File | null) => {
        if (!file) return;
        setUploadingProof(true);
        try {
            const urlData = await apiFetch("/admin/teacher-payments/proof/upload-url", token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload file");
            setProofPath(urlData.path);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to upload proof." });
        } finally {
            setUploadingProof(false);
        }
    };

    const saveAndApprove = async (approve: boolean) => {
        setSaving(true);
        try {
            await apiFetch(`/admin/teacher-payments/${payment.id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ approvedAmount: Number(approvedAmount), adminNotes: notes, approve }),
            });
            notifications.show({ color: "teal", message: approve ? "Payment approved." : "Changes saved." });
            onChanged();
            if (approve) onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to save." });
        } finally {
            setSaving(false);
        }
    };

    const doReject = async () => {
        setRejecting(true);
        try {
            await apiFetch(`/admin/teacher-payments/${payment.id}/reject`, token, {
                method: "POST",
                body: JSON.stringify({ reason: rejectReason || undefined }),
            });
            notifications.show({ color: "teal", message: "Payment rejected." });
            onChanged();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to reject." });
        } finally {
            setRejecting(false);
        }
    };

    const doPay = async () => {
        if (!proofPath || !transactionId.trim()) return;
        setPaying(true);
        try {
            await apiFetch(`/admin/teacher-payments/${payment.id}/pay`, token, {
                method: "POST",
                body: JSON.stringify({ proofUrl: proofPath, transactionId: transactionId.trim(), notes: payNotes || undefined }),
            });
            notifications.show({ color: "teal", message: "Marked as paid." });
            onChanged();
            setConfirmPay(false);
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to mark as paid." });
        } finally {
            setPaying(false);
        }
    };

    return (
        <Modal opened onClose={onClose} title={`${payment.teacherName} - ${payment.batchName}`} size="lg" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <span className="text-sm" style={{ color: c.textMuted }}>{payment.teacherEmail}</span>
                        <Badge color="#64748B">ID {shortId(payment.teacherId)}</Badge>
                    </div>
                    <Badge color={STATUS_COLOR[payment.status]}>{payment.status}</Badge>
                </div>
                <p className="text-sm" style={{ color: c.textMuted }}>
                    Period: {new Date(payment.periodStart).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    {" - "}
                    {new Date(payment.periodEnd).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </p>

                <NumberInput label="Amount to pay (₹)" value={approvedAmount} onChange={setApprovedAmount} min={1} disabled={!canEdit} />
                <Textarea label="Admin notes" value={notes} onChange={setNotes} minRows={2} />

                {payment.status === "rejected" && payment.rejectionReason ? (
                    <p className="text-sm" style={{ color: colors.danger }}>Rejected: {payment.rejectionReason}</p>
                ) : null}
                {payment.status === "failed" && payment.rejectionReason ? (
                    <p className="text-sm" style={{ color: colors.danger }}>Payout failed: {payment.rejectionReason}</p>
                ) : null}
                {payment.status === "paid" ? (
                    <div className="flex items-center gap-3 flex-wrap">
                        {payment.proofUrl ? (
                            <a href={payment.proofUrl} target="_blank" rel="noopener noreferrer">
                                <Button size="xs" variant="outline" color="teal" leftSection={<FileText size={14} />}>
                                    View proof of payment
                                </Button>
                            </a>
                        ) : null}
                        {payment.transactionId ? (
                            <span className="text-xs font-mono" style={{ color: c.textMuted }}>Txn ID: {payment.transactionId}</span>
                        ) : null}
                    </div>
                ) : null}

                <div>
                    <p className="text-sm font-semibold mb-2" style={{ color: c.textPrimary }}>Classes in period ({payment.classesCompleted} completed)</p>
                    {reportLoading ? (
                        <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                    ) : (
                        <div className="overflow-auto rounded-lg" style={{ maxHeight: 220, border: `1px solid ${c.border}` }}>
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr style={{ borderBottom: `1px solid ${c.border}` }}>
                                        <th className="px-2.5 py-1.5 text-xs font-semibold" style={{ color: c.textMuted }}>Class</th>
                                        <th className="px-2.5 py-1.5 text-xs font-semibold" style={{ color: c.textMuted }}>Date</th>
                                        <th className="px-2.5 py-1.5 text-xs font-semibold" style={{ color: c.textMuted }}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(reportData?.classes || []).map((cl: any) => (
                                        <tr key={cl.id} style={{ borderTop: `1px solid ${c.border}` }}>
                                            <td className="px-2.5 py-1.5 text-xs">{cl.title}</td>
                                            <td className="px-2.5 py-1.5 text-xs" style={{ color: c.textMuted }}>{new Date(cl.scheduledFor).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                                            <td className="px-2.5 py-1.5"><Badge color="#64748B">{cl.status}</Badge></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {payment.status === "requested" ? (
                    <div className="pt-4 mt-1 flex justify-end gap-2 flex-wrap" style={{ borderTop: `1px solid ${c.border}` }}>
                        {!rejectOpen ? (
                            <Button variant="outline" color="red" leftSection={<Close size={16} />} onClick={() => setRejectOpen(true)}>Reject</Button>
                        ) : (
                            <div className="flex items-center gap-2">
                                <Textarea placeholder="Reason (optional)" value={rejectReason} onChange={setRejectReason} minRows={1} className="w-[220px]" />
                                <Button color="red" size="xs" loading={rejecting} onClick={doReject}>Confirm reject</Button>
                            </div>
                        )}
                        <Button variant="outline" loading={saving} onClick={() => saveAndApprove(false)}>Save</Button>
                        <Button leftSection={<Check size={16} />} loading={saving} onClick={() => saveAndApprove(true)}>Approve</Button>
                    </div>
                ) : null}

                {payment.status === "approved" || payment.status === "failed" ? (
                    <div className="pt-4 mt-1 flex flex-col gap-3" style={{ borderTop: `1px solid ${c.border}` }}>
                        {payment.status === "approved" ? (
                            <div className="flex justify-end">
                                <Button variant="outline" size="xs" loading={saving} onClick={() => saveAndApprove(false)}>Save changes</Button>
                            </div>
                        ) : null}

                        <div>
                            <p className="text-sm font-semibold mb-2" style={{ color: c.textPrimary }}>Send payment to</p>
                            {payoutDetailsLoading ? (
                                <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                            ) : payoutDetailsData?.details ? (
                                <div className="rounded-lg p-2.5" style={{ border: `1px solid ${c.border}` }}>
                                    <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>{payoutDetailsData.details.accountHolderName}</p>
                                    {/* accountNumber/ifsc/vpa/email/contact are only ever null for a
                                        payout-details row saved before this manual-payout design (the
                                        old Razorpay-backed version never stored the raw values) - fall
                                        back to maskedDetail, the one thing every row has. */}
                                    {payoutDetailsData.details.payoutMethod === "bank" && payoutDetailsData.details.accountNumber ? (
                                        <p className="text-xs" style={{ color: c.textMuted }}>A/C {payoutDetailsData.details.accountNumber} · IFSC {payoutDetailsData.details.ifsc}</p>
                                    ) : payoutDetailsData.details.payoutMethod === "vpa" && payoutDetailsData.details.vpa ? (
                                        <p className="text-xs" style={{ color: c.textMuted }}>UPI: {payoutDetailsData.details.vpa}</p>
                                    ) : (
                                        <p className="text-xs" style={{ color: c.textMuted }}>{payoutDetailsData.details.maskedDetail} <span className="italic">(saved before manual payouts - ask the teacher to re-save their payout details for the full account info)</span></p>
                                    )}
                                    {payoutDetailsData.details.email || payoutDetailsData.details.contact ? (
                                        <p className="text-xs" style={{ color: c.textMuted }}>{payoutDetailsData.details.email} · {payoutDetailsData.details.contact}</p>
                                    ) : null}
                                </div>
                            ) : (
                                <p className="text-sm" style={{ color: colors.danger }}>This teacher has not set up payout details yet.</p>
                            )}
                        </div>

                        <div>
                            <p className="text-sm font-semibold mb-2" style={{ color: c.textPrimary }}>Proof of payment</p>
                            <div className="flex items-center gap-2.5">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,application/pdf"
                                    className="hidden"
                                    onChange={(e) => uploadProof(e.target.files?.[0] || null)}
                                />
                                <Button variant="outline" size="xs" loading={uploadingProof} leftSection={<Upload1 size={14} />} onClick={() => fileInputRef.current?.click()}>
                                    {proofPath ? "Replace screenshot" : "Attach screenshot"}
                                </Button>
                                {proofPath ? <span className="text-xs" style={{ color: colors.success }}>Uploaded ✓</span> : null}
                            </div>
                        </div>

                        <TextInput
                            label="Transaction ID"
                            description="The bank/UPI reference number for this transfer"
                            placeholder="e.g. UPI Ref 402816273891"
                            value={transactionId}
                            onChange={setTransactionId}
                            required
                        />

                        <Textarea
                            label="Payment notes"
                            placeholder="e.g. Paid via UPI, ref #12345"
                            value={payNotes}
                            onChange={setPayNotes}
                        />

                        <div className="flex justify-end">
                            <Button
                                color="teal"
                                leftSection={<Send1 size={16} />}
                                disabled={!proofPath || !transactionId.trim() || !payoutDetailsData?.details}
                                onClick={() => setConfirmPay(true)}
                            >
                                Mark as paid
                            </Button>
                        </div>
                    </div>
                ) : null}
            </div>

            <ConfirmModal
                opened={confirmPay}
                onClose={() => setConfirmPay(false)}
                onConfirm={doPay}
                title="Mark as paid"
                message={`Confirm you've sent ₹${approvedAmount} to ${payment.teacherName} manually - this records the payment as sent and notifies them.`}
                confirmLabel="Mark as paid"
                loading={paying}
                danger={false}
            />
        </Modal>
    );
}

export default function TeacherPayoutsTab({ token }: { token: string }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/teacher-payments${statusFilter !== "all" ? `?status=${statusFilter}` : ""}`, token] : null,
        swrFetcher,
    );
    const [selected, setSelected] = useScreen<TeacherPaymentRow | null>("payout", null, (id) => payments.find((x) => x.id === id));

    const payments: TeacherPaymentRow[] = data?.payments || [];

    const stats = useMemo(() => {
        const pendingReview = payments.filter((p) => p.status === "requested").length;
        const awaitingPayout = payments.filter((p) => p.status === "approved").reduce((s, p) => s + (p.approvedAmount ?? p.requestedAmount), 0);
        const now = new Date();
        const paidThisMonth = payments
            .filter((p) => p.status === "paid" && p.paidAt && new Date(p.paidAt).getMonth() === now.getMonth() && new Date(p.paidAt).getFullYear() === now.getFullYear())
            .reduce((s, p) => s + (p.approvedAmount ?? p.requestedAmount), 0);
        return { pendingReview, awaitingPayout, paidThisMonth };
    }, [payments]);

    const columns: ManagementTableColumn<TeacherPaymentRow>[] = [
        {
            key: "teacher",
            label: "Teacher",
            render: (p) => (
                <div>
                    <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold truncate">{p.teacherName}</span>
                        <Badge color="#64748B">{shortId(p.teacherId)}</Badge>
                    </div>
                    <p className="text-xs" style={{ color: c.textMuted }}>{p.teacherEmail}</p>
                </div>
            ),
        },
        { key: "batch", label: "Batch", render: (p) => <span className="text-sm">{p.batchName}</span> },
        {
            key: "amount",
            label: "Amount",
            render: (p) =>
                p.approvedAmount !== null && p.approvedAmount !== p.requestedAmount ? (
                    <div>
                        <p className="text-xs line-through" style={{ color: c.textMuted }}>Requested ₹{p.requestedAmount.toLocaleString("en-IN")}</p>
                        <p className="font-semibold">₹{p.approvedAmount.toLocaleString("en-IN")}</p>
                    </div>
                ) : (
                    <span className="font-semibold">₹{(p.approvedAmount ?? p.requestedAmount).toLocaleString("en-IN")}</span>
                ),
        },
        {
            key: "status",
            label: "Status",
            render: (p) => (
                <div className="flex items-center gap-1.5">
                    <Badge color={STATUS_COLOR[p.status]}>{p.status}</Badge>
                    {p.adminNotes ? (
                        <Tooltip label={p.adminNotes}>
                            <FileText size={14} className="shrink-0" style={{ color: c.textMuted }} />
                        </Tooltip>
                    ) : null}
                </div>
            ),
        },
        { key: "requestedAt", label: "Requested", render: (p) => new Date(p.requestedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
        {
            key: "actions",
            label: "",
            render: (p) => (
                <Button size="xs" variant="outline" onClick={() => setSelected(p)}>
                    {p.status === "requested" || p.status === "approved" || p.status === "failed" ? "Review" : "View"}
                </Button>
            ),
        },
    ];

    return (
        <div className="flex flex-col gap-6">
            <StatStrip>
                <StatCard label="Pending review" value={String(stats.pendingReview)} icon={<ClockThree size={20} />} />
                <StatCard label="Awaiting payout" value={`₹${stats.awaitingPayout.toLocaleString("en-IN")}`} icon={<Wallet2 size={20} />} />
                <StatCard label="Paid this month" value={`₹${stats.paidThisMonth.toLocaleString("en-IN")}`} icon={<CalendarTime size={20} />} />
            </StatStrip>

            <div className="flex items-start justify-between flex-wrap gap-3">
                <p className="font-semibold mt-1.5" style={{ color: c.textPrimary }}>Withdrawal requests</p>
                <Select
                    label="Status"
                    value={statusFilter}
                    onChange={(v) => setStatusFilter(v || "all")}
                    data={[
                        { value: "all", label: "All" },
                        { value: "requested", label: "Requested" },
                        { value: "approved", label: "Approved" },
                        { value: "paid", label: "Paid" },
                        { value: "rejected", label: "Rejected" },
                        { value: "failed", label: "Failed" },
                    ]}
                    style={{ width: 160 }}
                />
            </div>

            {isLoading ? (
                <p className="text-sm" style={{ color: c.textMuted }}>Loading…</p>
            ) : (
                <ManagementTable
                    rows={payments}
                    columns={columns}
                    getId={(p) => p.id}
                    getSearchText={(p) => `${p.teacherName} ${p.teacherEmail} ${p.batchName} ${shortId(p.teacherId)}`}
                    searchPlaceholder="Search by teacher or batch..."
                    emptyMessage="No withdrawal requests found."
                />
            )}

            {selected ? (
                <DetailModal token={token} payment={selected} onClose={() => setSelected(null)} onChanged={() => mutate()} />
            ) : null}
        </div>
    );
}
