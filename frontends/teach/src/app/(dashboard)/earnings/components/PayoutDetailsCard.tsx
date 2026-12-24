"use client";
import { useEffect, useState, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { TextInput, Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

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

type PayoutDetails = { configured: boolean; accountHolderName?: string; payoutMethod?: "bank" | "vpa"; maskedDetail?: string; bankName?: string | null; branchName?: string | null; accountType?: string | null; hasPan?: boolean };

function PayoutDetailsForm({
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
    const [bank, setBank] = useState({ bankName: details.bankName ?? "", branchName: details.branchName ?? "", accountType: details.accountType ?? "savings", panNumber: "" });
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
                body: JSON.stringify({ method, accountHolderName, accountNumber, ifsc, vpa, email, contact, ...bank }),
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
                        <p className="text-xs text-slate-500">{[details.bankName, details.maskedDetail, details.accountType && `${details.accountType} account`].filter(Boolean).join(", ")}</p>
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
                    <p className="text-xs text-slate-500 mt-0.5">Payslips are paid by manual transfer from an admin - these details tell them where to send your money.</p>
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
                        <TextInput label="Bank name" value={bank.bankName} onChange={(bankName) => setBank({ ...bank, bankName })} />
                        <TextInput label="Branch" value={bank.branchName} onChange={(branchName) => setBank({ ...bank, branchName })} />
                        <Select label="Account type" value={bank.accountType} onChange={(v) => setBank({ ...bank, accountType: v ?? "savings" })} data={[{ value: "savings", label: "Savings" }, { value: "current", label: "Current" }]} />
                    </div>
                ) : (
                    <TextInput label="UPI ID" placeholder="name@bank" value={vpa} onChange={setVpa} />
                )}
                <TextInput label="PAN" placeholder="ABCDE1234F" description={details.hasPan ? "Saved. Leave blank to keep it." : undefined} value={bank.panNumber} onChange={(v) => setBank({ ...bank, panNumber: v.toUpperCase() })} />
                <div className="flex justify-end gap-2 pt-1">
                    {details.configured ? <Button variant="subtle" onClick={() => setEditing(false)}>Cancel</Button> : null}
                    <Button onClick={submit} loading={saving}>Save payout details</Button>
                </div>
            </div>
        </div>
    );
}

// Admin pays payslips by manual bank/UPI transfer, so a teacher without saved
// details can't be paid - surfaced here rather than buried in a tab.
export default function PayoutDetailsCard({ token, defaultName, defaultEmail, defaultPhone }: { token: string; defaultName?: string; defaultEmail?: string; defaultPhone?: string }) {
    const [details, setDetails] = useState<PayoutDetails | null>(null);
    const [failed, setFailed] = useState(false);
    const load = useCallback(async () => {
        try {
            setDetails(await apiFetch("/teacher/payout-details", token));
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, [token]);
    useEffect(() => { load(); }, [load]);

    if (failed) return <p className="text-sm text-red-600">Could not load payout details.</p>;
    if (!details) return <p className="text-sm text-[var(--text-muted)]">Loading payout details...</p>;
    return <PayoutDetailsForm token={token} details={details} onSaved={load} defaultName={defaultName} defaultEmail={defaultEmail} defaultPhone={defaultPhone} />;
}
