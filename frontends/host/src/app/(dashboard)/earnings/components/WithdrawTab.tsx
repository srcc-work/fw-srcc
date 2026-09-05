"use client";
import { useEffect, useState, useCallback } from "react";
import {
    Button,
    TextInput,
    Select,
    Badge,
    Table,
    Loader,
    Paper,
    Text as MText,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconWallet, IconCheck, IconClock } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { formatCurrency, formatDate } from "@/modules/teacher/components";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import PaymentDetailModal from "./PaymentDetailModal";

// Mirrors the backend's validateVpa/IFSC_REGEX in teacherPaymentControllers.ts
// — this is just for instant feedback before hitting the network; the
// backend is the real source of truth and re-validates independently.
const VPA_SHAPE_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@([a-zA-Z][a-zA-Z0-9.\-]{1,64})$/;
const KNOWN_VPA_HANDLES = new Set([
    "okaxis", "okhdfcbank", "okicici", "oksbi", "okbizaxis",
    "ybl", "ibl", "axl", "phonepe",
    "paytm",
    "apl", "yapl",
    "waaxis", "wahdfcbank", "waicici", "wasbi",
    "upi", "npci",
    "axisbank", "hdfcbank", "icici", "sbi", "sib",
    "yesbank", "yesbankltd", "kotak", "kotak811", "rbl", "idfcbank",
    "federal", "indus", "indusind", "pnb", "unionbank", "unionbankofindia",
    "centralbank", "cbin", "boi", "barodampay", "cnrb", "idbi", "dbs",
    "jiopay", "jio", "freecharge", "airtel", "fam", "slice", "cred",
    "naviaxis", "dcb", "dcbbank", "equitas", "ujjivan", "utkarsh", "uco",
    "karb", "csb", "postbank",
]);
function vpaError(vpa: string): string | null {
    const match = VPA_SHAPE_REGEX.exec(vpa.trim());
    if (!match) return "Enter a valid UPI ID, e.g. name@okaxis or name@paytm.";
    if (!KNOWN_VPA_HANDLES.has(match[1].toLowerCase())) {
        return `"@${match[1]}" isn't a UPI handle we recognize — check for a typo (e.g. name@okaxis, name@paytm, name@ybl).`;
    }
    return null;
}
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

type PayoutDetails = { configured: boolean; accountHolderName?: string; payoutMethod?: "bank" | "vpa"; maskedDetail?: string };
type EligibilityRow = {
    batchId: string;
    batchName: string;
    rate: number;
    daysRemaining: number;
    batchEnded: boolean;
    eligible: boolean;
    pendingRequest: { id: string; status: string; requestedAmount: number } | null;
};
type PaymentRow = {
    id: string;
    batchName: string;
    requestedAmount: number;
    approvedAmount: number | null;
    status: "requested" | "approved" | "paid" | "rejected" | "failed";
    requestedAt: string;
    paidAt: string | null;
    rejectionReason: string | null;
    // Set when an admin adjusted the amount (or just left a note while
    // approving/paying) — shown next to the amount so a teacher who gets
    // paid a different amount than they requested can see why.
    adminNotes: string | null;
    // Signed URL (never a raw path — see storageUrl.ts) to the screenshot/
    // receipt the admin attached as proof of the manual transfer.
    proofUrl: string | null;
};

const STATUS_COLOR: Record<PaymentRow["status"], string> = {
    requested: "yellow",
    approved: "blue",
    paid: "teal",
    rejected: "red",
    failed: "red",
};

function PayoutDetailsCard({
    token,
    details,
    onSaved,
    defaultName,
    defaultEmail,
    defaultPhone,
}: {
    token: string;
    details: PayoutDetails;
    onSaved: () => void;
    // Prefilled from the teacher's existing profile (name/email/phone we
    // already have on file) so the form isn't blank on first open — still
    // fully editable, since a payout account can legitimately use different
    // contact details than the profile.
    defaultName?: string;
    defaultEmail?: string;
    defaultPhone?: string;
}) {
    const [editing, setEditing] = useState(!details.configured);
    const [method, setMethod] = useState<"bank" | "vpa">("bank");
    const [accountHolderName, setAccountHolderName] = useState(defaultName || "");
    const [accountNumber, setAccountNumber] = useState("");
    const [ifsc, setIfsc] = useState("");
    const [vpa, setVpa] = useState("");
    const [email, setEmail] = useState(defaultEmail || "");
    const [contact, setContact] = useState(defaultPhone || "");
    const [saving, setSaving] = useState(false);

    // Profile defaults arrive from a separate SWR fetch (/auth/me) that can
    // resolve after this card's first render — sync them in once they land,
    // but only into a field the teacher hasn't already typed into.
    useEffect(() => {
        if (defaultName) setAccountHolderName((v) => (v ? v : defaultName));
    }, [defaultName]);
    useEffect(() => {
        if (defaultEmail) setEmail((v) => (v ? v : defaultEmail));
    }, [defaultEmail]);
    useEffect(() => {
        if (defaultPhone) setContact((v) => (v ? v : defaultPhone));
    }, [defaultPhone]);

    const submit = async () => {
        if (!accountHolderName || !email || !contact) {
            notifications.show({ color: "red", message: "Name, email, and phone are required." });
            return;
        }
        if (method === "bank") {
            if (!accountNumber || !ifsc) {
                notifications.show({ color: "red", message: "Account number and IFSC are required." });
                return;
            }
            if (!/^\d{9,18}$/.test(accountNumber.trim())) {
                notifications.show({ color: "red", message: "Account number must be 9–18 digits." });
                return;
            }
            if (!IFSC_REGEX.test(ifsc.trim().toUpperCase())) {
                notifications.show({ color: "red", message: "Enter a valid IFSC code, e.g. HDFC0001234." });
                return;
            }
        }
        if (method === "vpa") {
            if (!vpa) {
                notifications.show({ color: "red", message: "UPI ID is required." });
                return;
            }
            const err = vpaError(vpa);
            if (err) {
                notifications.show({ color: "red", message: err });
                return;
            }
        }
        setSaving(true);
        try {
            await apiFetch("/teacher/payout-details", token, {
                method: "POST",
                body: JSON.stringify({ method, accountHolderName, accountNumber, ifsc, vpa, email, contact }),
            });
            notifications.show({ color: "teal", message: "Payout details saved." });
            setEditing(false);
            onSaved();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to save payout details." });
        } finally {
            setSaving(false);
        }
    };

    if (!editing) {
        return (
            <Paper p="md" radius="md" withBorder>
                <div className="flex items-center justify-between gap-3 max-w-xl">
                    <div className="min-w-0">
                        <MText size="sm" fw={600}>{details.accountHolderName}</MText>
                        <MText size="xs" c="dimmed">{details.maskedDetail}</MText>
                    </div>
                    <Button variant="outline" size="xs" onClick={() => setEditing(true)} className="shrink-0">Update</Button>
                </div>
            </Paper>
        );
    }

    return (
        <Paper p="lg" radius="md" withBorder>
            <div className="flex flex-col gap-4 max-w-xl">
                <div>
                    <MText size="sm" fw={600}>Payout details</MText>
                    <MText size="xs" c="dimmed" mt={2}>Payouts are sent manually by an admin — these details are just so they know where to send your payment.</MText>
                </div>
                <TextInput label="Account holder name" value={accountHolderName} onChange={(e) => setAccountHolderName(e.currentTarget.value)} />
                <div className="grid grid-cols-2 gap-4">
                    <TextInput label="Email" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
                    <TextInput label="Phone" value={contact} onChange={(e) => setContact(e.currentTarget.value)} />
                </div>
                <Select label="Payout method" value={method} onChange={(v) => setMethod((v as "bank" | "vpa") || "bank")} data={[{ value: "bank", label: "Bank account" }, { value: "vpa", label: "UPI" }]} />
                {method === "bank" ? (
                    <div className="grid grid-cols-2 gap-4">
                        <TextInput label="Account number" value={accountNumber} onChange={(e) => setAccountNumber(e.currentTarget.value)} />
                        <TextInput label="IFSC" value={ifsc} onChange={(e) => setIfsc(e.currentTarget.value.toUpperCase())} />
                    </div>
                ) : (
                    <TextInput label="UPI ID" placeholder="name@bank" value={vpa} onChange={(e) => setVpa(e.currentTarget.value)} />
                )}
                <div className="flex justify-end gap-2 pt-1">
                    {details.configured ? <Button variant="subtle" onClick={() => setEditing(false)}>Cancel</Button> : null}
                    <Button onClick={submit} loading={saving}>Save payout details</Button>
                </div>
            </div>
        </Paper>
    );
}

export default function WithdrawTab({
    token,
    defaultName,
    defaultEmail,
    defaultPhone,
}: {
    token: string;
    defaultName?: string;
    defaultEmail?: string;
    defaultPhone?: string;
}) {
    const [payoutDetails, setPayoutDetails] = useState<PayoutDetails | null>(null);
    const [eligibility, setEligibility] = useState<EligibilityRow[]>([]);
    const [history, setHistory] = useState<PaymentRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [confirmBatch, setConfirmBatch] = useState<EligibilityRow | null>(null);
    const [requesting, setRequesting] = useState(false);
    const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [detailsRes, eligibilityRes, historyRes] = await Promise.all([
                apiFetch("/teacher/payout-details", token),
                apiFetch("/teacher/payments/eligibility", token),
                apiFetch("/teacher/payments", token),
            ]);
            setPayoutDetails(detailsRes);
            setEligibility(eligibilityRes.batches || []);
            setHistory(historyRes.payments || []);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to load payment data." });
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => { load(); }, [load]);

    const handleWithdraw = async () => {
        if (!confirmBatch) return;
        setRequesting(true);
        try {
            await apiFetch(`/teacher/payments/${confirmBatch.batchId}/request`, token, { method: "POST" });
            notifications.show({ color: "teal", message: "Withdrawal requested — an admin will review it shortly." });
            setConfirmBatch(null);
            await load();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to request withdrawal." });
        } finally {
            setRequesting(false);
        }
    };

    if (loading) {
        return <div className="flex justify-center py-16"><Loader /></div>;
    }

    return (
        <div className="flex flex-col gap-6 pb-8">
            {payoutDetails ? (
                <PayoutDetailsCard
                    token={token}
                    details={payoutDetails}
                    onSaved={load}
                    defaultName={defaultName}
                    defaultEmail={defaultEmail}
                    defaultPhone={defaultPhone}
                />
            ) : null}

            <div>
                <MText size="sm" fw={600} mb="xs">Batches eligible for withdrawal</MText>
                {eligibility.length === 0 ? (
                    <MText size="sm" c="dimmed">No paid batches yet — demo batches don't earn a payout.</MText>
                ) : (
                    <div className="flex flex-col gap-3">
                        {eligibility.map((b) => (
                            <Paper key={b.batchId} p="md" radius="lg" withBorder>
                                <div className="flex items-center justify-between gap-4">
                                    <div className="min-w-0">
                                        <MText size="sm" fw={600} lineClamp={1}>{b.batchName}</MText>
                                        <MText size="xs" c="dimmed" mt={2}>{formatCurrency(b.rate)} / month</MText>
                                        {!b.eligible && !b.pendingRequest ? (
                                            <MText size="xs" c="dimmed" mt={2}>
                                                {b.batchEnded ? "Batch ended" : `${b.daysRemaining} day${b.daysRemaining === 1 ? "" : "s"} until eligible`}
                                            </MText>
                                        ) : null}
                                    </div>
                                    <div className="shrink-0">
                                        {b.pendingRequest ? (
                                            <Badge color={STATUS_COLOR[b.pendingRequest.status as PaymentRow["status"]]} leftSection={<IconClock size={12} />}>
                                                {b.pendingRequest.status}
                                            </Badge>
                                        ) : (
                                            <Button
                                                size="xs"
                                                leftSection={<IconWallet size={14} />}
                                                disabled={!b.eligible || !payoutDetails?.configured}
                                                onClick={() => setConfirmBatch(b)}
                                            >
                                                Withdraw
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </Paper>
                        ))}
                    </div>
                )}
                {eligibility.length > 0 && !payoutDetails?.configured ? (
                    <MText size="xs" c="dimmed" mt="xs">Add your payout details above before you can withdraw.</MText>
                ) : null}
            </div>

            <div>
                <MText size="sm" fw={600} mb="xs">Payment history</MText>
                {history.length === 0 ? (
                    <Paper p="md" radius="md" withBorder>
                        <MText size="sm" c="dimmed">No payment requests yet.</MText>
                    </Paper>
                ) : (
                    <Paper p="md" radius="md" withBorder>
                    <Table.ScrollContainer minWidth={480}>
                        <Table verticalSpacing="sm" horizontalSpacing="md">
                            <Table.Thead>
                                <Table.Tr>
                                    <Table.Th>Batch</Table.Th>
                                    <Table.Th>Requested</Table.Th>
                                    <Table.Th ta="right">Amount</Table.Th>
                                    <Table.Th ta="right">Status</Table.Th>
                                </Table.Tr>
                            </Table.Thead>
                            <Table.Tbody>
                                {history.map((p) => (
                                    <Table.Tr key={p.id} onClick={() => setSelectedPaymentId(p.id)} style={{ cursor: "pointer" }}>
                                        <Table.Td><MText size="sm" fw={600}>{p.batchName}</MText></Table.Td>
                                        <Table.Td><MText size="xs" c="dimmed">{formatDate(p.requestedAt)}</MText></Table.Td>
                                        <Table.Td ta="right">
                                            {p.approvedAmount !== null && p.approvedAmount !== p.requestedAmount ? (
                                                <div className="flex flex-col items-end">
                                                    <MText size="xs" c="dimmed" td="line-through">You requested {formatCurrency(p.requestedAmount)}</MText>
                                                    <MText size="sm" fw={700}>{formatCurrency(p.approvedAmount)}</MText>
                                                </div>
                                            ) : (
                                                <MText size="sm" fw={700}>{formatCurrency(p.approvedAmount ?? p.requestedAmount)}</MText>
                                            )}
                                        </Table.Td>
                                        <Table.Td ta="right"><Badge size="sm" variant="light" color={STATUS_COLOR[p.status]}>{p.status}</Badge></Table.Td>
                                    </Table.Tr>
                                ))}
                            </Table.Tbody>
                        </Table>
                    </Table.ScrollContainer>
                    </Paper>
                )}
            </div>

            <ConfirmModal
                opened={!!confirmBatch}
                onClose={() => setConfirmBatch(null)}
                onConfirm={handleWithdraw}
                title="Request withdrawal"
                message={confirmBatch ? `Request ${formatCurrency(confirmBatch.rate)} for "${confirmBatch.batchName}"? An admin will review and approve this before it's paid out.` : ""}
                confirmLabel="Request"
                loading={requesting}
                danger={false}
            />

            {selectedPaymentId ? (
                <PaymentDetailModal
                    token={token}
                    paymentId={selectedPaymentId}
                    onClose={() => setSelectedPaymentId(null)}
                />
            ) : null}
        </div>
    );
}
