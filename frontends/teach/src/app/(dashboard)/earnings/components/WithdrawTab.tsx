"use client";
import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { TextInput, Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { Wallet2, ClockThree } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { formatCurrency, formatDate } from "@/modules/teacher/components";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import PaymentDetailModal from "./PaymentDetailModal";

// Mirrors the backend's validateVpa/IFSC_REGEX in teacherPaymentControllers.ts
// - this is just for instant feedback before hitting the network; the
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
        return `"@${match[1]}" isn't a UPI handle we recognize - check for a typo (e.g. name@okaxis, name@paytm, name@ybl).`;
    }
    return null;
}
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

type PayoutDetails = { configured: boolean; accountHolderName?: string; payoutMethod?: "bank" | "vpa"; maskedDetail?: string };
type EligibilityRow = {
    batchId: string;
    batchName: string;
    rate: number;
    period: string;
    periodLabel: string;
    classesCompleted: number;
    eligible: boolean;
    pendingRequest: { id: string; status: string; requestedAmount: number } | null;
};
type PaymentRow = {
    id: string;
    batchName: string;
    period: string;
    requestedAmount: number;
    approvedAmount: number | null;
    status: "requested" | "approved" | "paid" | "rejected" | "failed";
    requestedAt: string;
    paidAt: string | null;
    rejectionReason: string | null;
    // Set when an admin adjusted the amount (or just left a note while
    // approving/paying) - shown next to the amount so a teacher who gets
    // paid a different amount than they requested can see why.
    adminNotes: string | null;
    // Signed URL (never a raw path - see storageUrl.ts) to the screenshot/
    // receipt the admin attached as proof of the manual transfer.
    proofUrl: string | null;
};

const STATUS_HEX: Record<PaymentRow["status"], string> = {
    requested: "#F59E0B",
    approved: "#3B82F6",
    paid: "#0ca678",
    rejected: "#e03131",
    failed: "#e03131",
};

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
    return (
        <span className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5" style={{ backgroundColor: color, color: "#FFFFFF" }}>
            {children}
        </span>
    );
}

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
    // already have on file) so the form isn't blank on first open - still
    // fully editable, since a payout account can legitimately use different
    // contact details than the profile.
    defaultName?: string;
    defaultEmail?: string;
    defaultPhone?: string;
}) {
    const notifications = useNotifications();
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
    // resolve after this card's first render - sync them in once they land,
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
                notifications.show({ color: "red", message: "Account number must be 9-18 digits." });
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
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between gap-3 max-w-xl">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold">{details.accountHolderName}</p>
                        <p className="text-xs text-slate-500">{details.maskedDetail}</p>
                    </div>
                    <Button variant="outline" size="xs" onClick={() => setEditing(true)} className="shrink-0">Update</Button>
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col gap-4 max-w-xl">
                <div>
                    <p className="text-sm font-semibold">Payout details</p>
                    <p className="text-xs text-slate-500 mt-0.5">Payouts are sent manually by an admin - these details are just so they know where to send your payment.</p>
                </div>
                <TextInput label="Account holder name" value={accountHolderName} onChange={setAccountHolderName} />
                <div className="grid grid-cols-2 gap-4">
                    <TextInput label="Email" value={email} onChange={setEmail} />
                    <TextInput label="Phone" value={contact} onChange={setContact} />
                </div>
                <Select label="Payout method" value={method} onChange={(v) => setMethod((v as "bank" | "vpa") || "bank")} data={[{ value: "bank", label: "Bank account" }, { value: "vpa", label: "UPI" }]} />
                {method === "bank" ? (
                    <div className="grid grid-cols-2 gap-4">
                        <TextInput label="Account number" value={accountNumber} onChange={setAccountNumber} />
                        <TextInput label="IFSC" value={ifsc} onChange={(v) => setIfsc(v.toUpperCase())} />
                    </div>
                ) : (
                    <TextInput label="UPI ID" placeholder="name@bank" value={vpa} onChange={setVpa} />
                )}
                <div className="flex justify-end gap-2 pt-1">
                    {details.configured ? <Button variant="subtle" onClick={() => setEditing(false)}>Cancel</Button> : null}
                    <Button onClick={submit} loading={saving}>Save payout details</Button>
                </div>
            </div>
        </div>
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
    const notifications = useNotifications();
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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token]);

    useEffect(() => { load(); }, [load]);

    const handleWithdraw = async () => {
        if (!confirmBatch) return;
        setRequesting(true);
        try {
            await apiFetch(`/teacher/payments/${confirmBatch.batchId}/request`, token, {
                method: "POST",
                body: JSON.stringify({ period: confirmBatch.period }),
            });
            notifications.show({ color: "teal", message: "Withdrawal requested - an admin will review it shortly." });
            setConfirmBatch(null);
            await load();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to request withdrawal." });
        } finally {
            setRequesting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-16">
                <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
            </div>
        );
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
                <p className="text-sm font-semibold mb-2">Periods eligible for withdrawal</p>
                {eligibility.length === 0 ? (
                    <p className="text-sm text-slate-500">Nothing to withdraw yet - a month becomes eligible once it's fully elapsed and you've taught at least one completed class in it.</p>
                ) : (
                    <div className="flex flex-col gap-3">
                        {eligibility.map((b) => (
                            <div key={`${b.batchId}-${b.period}`} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                                <div className="flex items-center justify-between gap-4">
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold truncate">{b.batchName}</p>
                                        <p className="text-xs text-slate-500 mt-0.5">{b.periodLabel} · {formatCurrency(b.rate)} · {b.classesCompleted} class{b.classesCompleted === 1 ? "" : "es"}</p>
                                    </div>
                                    <div className="shrink-0">
                                        {b.pendingRequest ? (
                                            <Badge color={STATUS_HEX[b.pendingRequest.status as PaymentRow["status"]]}>
                                                <ClockThree size={12} /> {b.pendingRequest.status}
                                            </Badge>
                                        ) : (
                                            <Button
                                                size="xs"
                                                leftSection={<Wallet2 size={14} />}
                                                disabled={!b.eligible || !payoutDetails?.configured}
                                                onClick={() => setConfirmBatch(b)}
                                            >
                                                Withdraw
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                {eligibility.length > 0 && !payoutDetails?.configured ? (
                    <p className="text-xs text-slate-500 mt-2">Add your payout details above before you can withdraw.</p>
                ) : null}
            </div>

            <div>
                <p className="text-sm font-semibold mb-2">Payment history</p>
                {history.length === 0 ? (
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700">
                        <p className="text-sm text-slate-500">No payment requests yet.</p>
                    </div>
                ) : (
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
                        <table className="w-full text-sm" style={{ minWidth: 480 }}>
                            <thead>
                                <tr className="border-b border-slate-200 dark:border-slate-700">
                                    <th className="text-left font-semibold py-2 px-2">Batch</th>
                                    <th className="text-left font-semibold py-2 px-2">Period</th>
                                    <th className="text-left font-semibold py-2 px-2">Requested</th>
                                    <th className="text-right font-semibold py-2 px-2">Amount</th>
                                    <th className="text-right font-semibold py-2 px-2">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((p) => (
                                    <tr key={p.id} onClick={() => setSelectedPaymentId(p.id)} className="cursor-pointer border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                        <td className="py-2 px-2"><span className="text-sm font-semibold">{p.batchName}</span></td>
                                        <td className="py-2 px-2"><span className="text-xs text-slate-500">{p.period}</span></td>
                                        <td className="py-2 px-2"><span className="text-xs text-slate-500">{formatDate(p.requestedAt)}</span></td>
                                        <td className="py-2 px-2 text-right">
                                            {p.approvedAmount !== null && p.approvedAmount !== p.requestedAmount ? (
                                                <div className="flex flex-col items-end">
                                                    <span className="text-xs text-slate-500 line-through">You requested {formatCurrency(p.requestedAmount)}</span>
                                                    <span className="text-sm font-bold">{formatCurrency(p.approvedAmount)}</span>
                                                </div>
                                            ) : (
                                                <span className="text-sm font-bold">{formatCurrency(p.approvedAmount ?? p.requestedAmount)}</span>
                                            )}
                                        </td>
                                        <td className="py-2 px-2 text-right"><Badge color={STATUS_HEX[p.status]}>{p.status}</Badge></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <ConfirmModal
                opened={!!confirmBatch}
                onClose={() => setConfirmBatch(null)}
                onConfirm={handleWithdraw}
                title="Request withdrawal"
                message={confirmBatch ? `Request ${formatCurrency(confirmBatch.rate)} for "${confirmBatch.batchName}" (${confirmBatch.periodLabel})? An admin will review and approve this before it's paid out.` : ""}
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
