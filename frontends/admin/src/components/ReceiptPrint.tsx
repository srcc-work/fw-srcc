"use client";
import { PrintSheet } from "@/components/PrintSheet";
import { fmtDate, inr } from "@/lib/format";

export interface Receipt {
    id: string; number: string; kind: "FEE" | "STUDY_ROOM"; payerName: string; description: string;
    amount: number; paymentMode: string; reference: string | null; issuedAt: string;
}

export const PAYMENT_MODE_OPTIONS = [
    { value: "CASH", label: "Cash" }, { value: "UPI", label: "UPI" }, { value: "CARD", label: "Card" },
    { value: "CHEQUE", label: "Cheque" }, { value: "BANK_TRANSFER", label: "Bank transfer" },
];
export const paymentModeLabel = (m: string) => PAYMENT_MODE_OPTIONS.find((o) => o.value === m)?.label ?? "Online";

export function ReceiptPrint({ receipt, onDone }: { receipt: Receipt; onDone: () => void }) {
    const rows = [
        ["Receipt number", receipt.number], ["Date", fmtDate(receipt.issuedAt)], ["Received from", receipt.payerName], ["For", receipt.description],
        ["Paid by", paymentModeLabel(receipt.paymentMode)], ...(receipt.reference ? [["Reference", receipt.reference]] : []),
    ];
    return (
        <PrintSheet onDone={onDone}>
            <div style={{ maxWidth: 560, margin: "0 auto", border: "1px solid #11224E", borderRadius: 12, padding: 32, color: "#11224E" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo.png" alt="" style={{ height: 48 }} />
                    <div><p style={{ fontSize: 20, fontWeight: 800 }}>SRCC</p><p style={{ fontSize: 13 }}>Payment receipt</p></div>
                </div>
                {rows.map(([k, v]) => (
                    <div key={k} style={{ display: "flex", gap: 16, padding: "8px 0", borderBottom: "1px solid #E2E8F0", fontSize: 14 }}>
                        <span style={{ width: 130, flexShrink: 0, color: "#64748B" }}>{k}</span><span style={{ fontWeight: 500 }}>{v}</span>
                    </div>
                ))}
                <div style={{ display: "flex", justifyContent: "space-between", padding: "16px 0 32px", fontSize: 20, fontWeight: 800 }}><span>Amount received</span><span>{inr(receipt.amount)}</span></div>
                <p style={{ textAlign: "right", fontSize: 12, color: "#64748B" }}>Authorised signature</p>
            </div>
        </PrintSheet>
    );
}
