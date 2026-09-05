"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import {
    Text,
    Badge,
    Select,
    Group,
    SimpleGrid,
    Button,
    Modal,
    NumberInput,
    TextInput,
    Textarea,
    Table,
    Loader,
    Tooltip,
    Paper,
    FileButton,
} from "@mantine/core";
import { IconWallet, IconClockDollar, IconCalendarDollar, IconCheck, IconX, IconSend, IconNotes, IconUpload, IconReceipt } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { shortId } from "@/lib/shortId";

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
    // Signed URL (never a raw path — see storageUrl.ts) to the screenshot/
    // receipt attached as proof of the manual transfer.
    proofUrl: string | null;
    transactionId: string | null;
}

const STATUS_COLOR: Record<TeacherPaymentRow["status"], string> = {
    requested: "yellow",
    approved: "blue",
    paid: "teal",
    rejected: "red",
    failed: "red",
};

function DetailModal({ token, payment, onClose, onChanged }: { token: string; payment: TeacherPaymentRow; onClose: () => void; onChanged: () => void }) {
    const { data: reportData, isLoading: reportLoading } = useSWR(
        [`/admin/teacher-payments/${payment.id}/report`, token],
        swrFetcher,
    );
    // Payouts are sent manually (bank transfer/UPI outside this app) — this
    // is the teacher's real, unmasked destination, fetched only here (every
    // other view of this data only ever sees maskedDetail).
    const { data: payoutDetailsData, isLoading: payoutDetailsLoading } = useSWR(
        payment.status === "approved" || payment.status === "failed"
            ? [`/admin/teacher-payments/${payment.id}/payout-details`, token]
            : null,
        swrFetcher,
    );
    const [approvedAmount, setApprovedAmount] = useState<number | string>(payment.approvedAmount ?? payment.requestedAmount);
    const [notes, setNotes] = useState(payment.adminNotes || "");
    const [saving, setSaving] = useState(false);
    const [rejecting, setRejecting] = useState(false);
    const [rejectReason, setRejectReason] = useState("");
    const [confirmPay, setConfirmPay] = useState(false);
    const [paying, setPaying] = useState(false);
    const [proofPath, setProofPath] = useState<string | null>(null);
    const [uploadingProof, setUploadingProof] = useState(false);
    const [payNotes, setPayNotes] = useState("");
    const [transactionId, setTransactionId] = useState("");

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
        <Modal opened onClose={onClose} title={`${payment.teacherName} — ${payment.batchName}`} size="lg">
            <div className="flex flex-col gap-4">
                <Group justify="space-between">
                    <Group gap="xs">
                        <Text size="sm" c="dimmed">{payment.teacherEmail}</Text>
                        <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace" }}>ID {shortId(payment.teacherId)}</Badge>
                    </Group>
                    <Badge color={STATUS_COLOR[payment.status]}>{payment.status}</Badge>
                </Group>
                <Text size="sm" c="dimmed">
                    Period: {new Date(payment.periodStart).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    {" – "}
                    {new Date(payment.periodEnd).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </Text>

                <Group grow>
                    <NumberInput label="Amount to pay (₹)" value={approvedAmount} onChange={setApprovedAmount} min={1} disabled={!canEdit} prefix="₹" />
                </Group>
                <Textarea label="Admin notes" value={notes} onChange={(e) => setNotes(e.currentTarget.value)} disabled={!canEdit} placeholder="Optional notes visible only to admins" />

                {payment.status === "rejected" && payment.rejectionReason ? (
                    <Text size="sm" c="red">Rejected: {payment.rejectionReason}</Text>
                ) : null}
                {payment.status === "failed" && payment.rejectionReason ? (
                    <Text size="sm" c="red">Payout failed: {payment.rejectionReason}</Text>
                ) : null}
                {payment.status === "paid" ? (
                    <Group gap="sm" wrap="wrap">
                        {payment.proofUrl ? (
                            <Button
                                size="xs"
                                variant="light"
                                color="teal"
                                leftSection={<IconReceipt size={14} />}
                                component="a"
                                href={payment.proofUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                View proof of payment
                            </Button>
                        ) : null}
                        {payment.transactionId ? (
                            <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>Txn ID: {payment.transactionId}</Text>
                        ) : null}
                    </Group>
                ) : null}

                <div>
                    <Text size="sm" fw={600} mb="xs">Classes in period ({payment.classesCompleted} completed)</Text>
                    {reportLoading ? (
                        <Loader size="sm" />
                    ) : (
                        <Table.ScrollContainer minWidth={400} mah={220}>
                            <Table verticalSpacing="xs" horizontalSpacing="sm">
                                <Table.Thead>
                                    <Table.Tr><Table.Th>Class</Table.Th><Table.Th>Date</Table.Th><Table.Th>Status</Table.Th></Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {(reportData?.classes || []).map((c: any) => (
                                        <Table.Tr key={c.id}>
                                            <Table.Td><Text size="xs">{c.title}</Text></Table.Td>
                                            <Table.Td><Text size="xs" c="dimmed">{new Date(c.scheduledFor).toLocaleDateString()}</Text></Table.Td>
                                            <Table.Td><Badge size="xs" variant="light">{c.status}</Badge></Table.Td>
                                        </Table.Tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                        </Table.ScrollContainer>
                    )}
                </div>

                {payment.status === "requested" ? (
                    <div className="pt-4 mt-1 border-t border-[var(--border)] flex justify-end gap-2">
                        <TextRejectField value={rejectReason} onChange={setRejectReason} onReject={doReject} rejecting={rejecting} />
                        <Button variant="light" loading={saving} onClick={() => saveAndApprove(false)}>Save</Button>
                        <Button leftSection={<IconCheck size={16} />} loading={saving} onClick={() => saveAndApprove(true)}>Approve</Button>
                    </div>
                ) : null}

                {payment.status === "approved" || payment.status === "failed" ? (
                    <div className="pt-4 mt-1 border-t border-[var(--border)] flex flex-col gap-3">
                        {payment.status === "approved" ? (
                            <div className="flex justify-end">
                                <Button variant="light" size="xs" loading={saving} onClick={() => saveAndApprove(false)}>Save changes</Button>
                            </div>
                        ) : null}

                        <div>
                            <Text size="sm" fw={600} mb="xs">Send payment to</Text>
                            {payoutDetailsLoading ? (
                                <Loader size="sm" />
                            ) : payoutDetailsData?.details ? (
                                <Paper p="sm" radius="md" withBorder>
                                    <Text size="sm" fw={600}>{payoutDetailsData.details.accountHolderName}</Text>
                                    {/* accountNumber/ifsc/vpa/email/contact are only ever null for a
                                        payout-details row saved before this manual-payout design (the
                                        old Razorpay-backed version never stored the raw values) — fall
                                        back to maskedDetail, the one thing every row has. */}
                                    {payoutDetailsData.details.payoutMethod === "bank" && payoutDetailsData.details.accountNumber ? (
                                        <Text size="xs" c="dimmed">A/C {payoutDetailsData.details.accountNumber} · IFSC {payoutDetailsData.details.ifsc}</Text>
                                    ) : payoutDetailsData.details.payoutMethod === "vpa" && payoutDetailsData.details.vpa ? (
                                        <Text size="xs" c="dimmed">UPI: {payoutDetailsData.details.vpa}</Text>
                                    ) : (
                                        <Text size="xs" c="dimmed">{payoutDetailsData.details.maskedDetail} <span className="italic">(saved before manual payouts — ask the teacher to re-save their payout details for the full account info)</span></Text>
                                    )}
                                    {payoutDetailsData.details.email || payoutDetailsData.details.contact ? (
                                        <Text size="xs" c="dimmed">{payoutDetailsData.details.email} · {payoutDetailsData.details.contact}</Text>
                                    ) : null}
                                </Paper>
                            ) : (
                                <Text size="sm" c="red">This teacher has not set up payout details yet.</Text>
                            )}
                        </div>

                        <div>
                            <Text size="sm" fw={600} mb="xs">Proof of payment</Text>
                            <Group gap="sm">
                                <FileButton onChange={uploadProof} accept="image/png,image/jpeg,image/webp,application/pdf">
                                    {(props) => (
                                        <Button {...props} variant="light" size="xs" loading={uploadingProof} leftSection={<IconUpload size={14} />}>
                                            {proofPath ? "Replace screenshot" : "Attach screenshot"}
                                        </Button>
                                    )}
                                </FileButton>
                                {proofPath ? <Text size="xs" c="teal">Uploaded ✓</Text> : null}
                            </Group>
                        </div>

                        <TextInput
                            label="Transaction ID"
                            description="The bank/UPI reference number for this transfer"
                            placeholder="e.g. UPI Ref 402816273891"
                            value={transactionId}
                            onChange={(e) => setTransactionId(e.currentTarget.value)}
                            required
                        />

                        <Textarea
                            label="Payment notes"
                            placeholder="e.g. Paid via UPI, ref #12345"
                            value={payNotes}
                            onChange={(e) => setPayNotes(e.currentTarget.value)}
                        />

                        <div className="flex justify-end">
                            <Button
                                color="teal"
                                leftSection={<IconSend size={16} />}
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
                message={`Confirm you've sent ₹${approvedAmount} to ${payment.teacherName} manually — this records the payment as sent and notifies them.`}
                confirmLabel="Mark as paid"
                loading={paying}
                danger={false}
            />
        </Modal>
    );
}

function TextRejectField({ value, onChange, onReject, rejecting }: { value: string; onChange: (v: string) => void; onReject: () => void; rejecting: boolean }) {
    const [open, setOpen] = useState(false);
    if (!open) {
        return <Button variant="light" color="red" leftSection={<IconX size={16} />} onClick={() => setOpen(true)}>Reject</Button>;
    }
    return (
        <Group gap="xs" wrap="nowrap">
            <Textarea placeholder="Reason (optional)" value={value} onChange={(e) => onChange(e.currentTarget.value)} w={220} autosize minRows={1} />
            <Button color="red" size="xs" loading={rejecting} onClick={onReject}>Confirm reject</Button>
        </Group>
    );
}

export default function TeacherPayoutsTab({ token }: { token: string }) {
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/teacher-payments${statusFilter !== "all" ? `?status=${statusFilter}` : ""}`, token] : null,
        swrFetcher,
    );
    const [selected, setSelected] = useState<TeacherPaymentRow | null>(null);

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
                    <Group gap={4} wrap="nowrap">
                        <Text fw={600} size="sm" truncate>{p.teacherName}</Text>
                        <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace", flexShrink: 0 }}>{shortId(p.teacherId)}</Badge>
                    </Group>
                    <Text size="xs" c="dimmed">{p.teacherEmail}</Text>
                </div>
            ),
        },
        { key: "batch", label: "Batch", render: (p) => <Text size="sm">{p.batchName}</Text> },
        {
            key: "amount",
            label: "Amount",
            render: (p) =>
                p.approvedAmount !== null && p.approvedAmount !== p.requestedAmount ? (
                    <div>
                        <Text size="xs" c="dimmed" td="line-through">Requested ₹{p.requestedAmount.toLocaleString("en-IN")}</Text>
                        <Text fw={600}>₹{p.approvedAmount.toLocaleString("en-IN")}</Text>
                    </div>
                ) : (
                    <Text fw={600}>₹{(p.approvedAmount ?? p.requestedAmount).toLocaleString("en-IN")}</Text>
                ),
        },
        {
            key: "status",
            label: "Status",
            render: (p) => (
                <Group gap={6} wrap="nowrap">
                    <Badge color={STATUS_COLOR[p.status]} variant="light" size="sm">{p.status}</Badge>
                    {p.adminNotes ? (
                        <Tooltip label={p.adminNotes} multiline maw={260}>
                            <IconNotes size={14} className="text-[var(--text-muted)] shrink-0" />
                        </Tooltip>
                    ) : null}
                </Group>
            ),
        },
        { key: "requestedAt", label: "Requested", render: (p) => new Date(p.requestedAt).toLocaleDateString() },
        {
            key: "actions",
            label: "",
            render: (p) => (
                <Button size="xs" variant="light" onClick={() => setSelected(p)}>
                    {p.status === "requested" || p.status === "approved" || p.status === "failed" ? "Review" : "View"}
                </Button>
            ),
        },
    ];

    return (
        <div className="flex flex-col gap-6">
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                <StatCard label="Pending review" value={String(stats.pendingReview)} icon={<IconClockDollar size={20} />} />
                <StatCard label="Awaiting payout" value={`₹${stats.awaitingPayout.toLocaleString("en-IN")}`} icon={<IconWallet size={20} />} delay={0.1} />
                <StatCard label="Paid this month" value={`₹${stats.paidThisMonth.toLocaleString("en-IN")}`} icon={<IconCalendarDollar size={20} />} delay={0.2} />
            </SimpleGrid>

            <Group justify="space-between" align="flex-start" wrap="wrap">
                <Text fw={600} mt={6}>Withdrawal requests</Text>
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
                    w={160}
                />
            </Group>

            {isLoading ? (
                <Text c="dimmed" size="sm">Loading…</Text>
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
