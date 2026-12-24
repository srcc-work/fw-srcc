"use client";
import { useState } from "react";
import useSWR from "swr";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Copy1, Check, Plug1 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { Modal } from "@/components/ui/Modal";
import { Tooltip } from "@/components/ui/Tooltip";
import { Divider } from "@/components/ui/FormFields";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PaymentDetailModalProps {
    token: string;
    paymentId: string;
    studentName: string;
    batchName: string;
    onClose: () => void;
}

function useDetailColors() {
    const { colorScheme } = useMantineColorScheme();
    return colorScheme === "dark" ? colors.dark : colors;
}

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
    return (
        <span className="inline-flex items-center text-xs font-semibold rounded-full px-2 py-0.5 text-white" style={{ backgroundColor: color }}>
            {children}
        </span>
    );
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
    const c = useDetailColors();
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-sm" style={{ color: c.textMuted }}>{label}</span>
            <span className={`text-sm font-medium text-right ${mono ? "font-mono" : ""}`} style={{ color: c.textPrimary, wordBreak: "break-all" }}>
                {value}
            </span>
        </div>
    );
}

function CopyableRow({ label, value }: { label: string; value: string }) {
    const c = useDetailColors();
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-sm" style={{ color: c.textMuted }}>{label}</span>
            <div className="flex items-center gap-1">
                <span className="text-sm font-medium font-mono" style={{ color: c.textPrimary }}>{value}</span>
                <Tooltip label={copied ? "Copied" : "Copy"}>
                    <button
                        type="button"
                        onClick={copy}
                        className="rounded p-1 hover:opacity-80 text-white"
                        style={{ backgroundColor: copied ? colors.success : c.textMuted }}
                        aria-label={`Copy ${label}`}
                    >
                        {copied ? <Check size={12} /> : <Copy1 size={12} />}
                    </button>
                </Tooltip>
            </div>
        </div>
    );
}

// Everything here except payment/order id is fetched live from Razorpay on
// open (see getAdminPaymentRazorpayDetails) - we only ever persist the two
// ids locally, never method/bank/card/fee details.
export default function PaymentDetailModal({ token, paymentId, studentName, batchName, onClose }: PaymentDetailModalProps) {
    const c = useDetailColors();
    const { data, isLoading } = useSWR(
        [`/admin/payments/${paymentId}/razorpay-details`, token],
        swrFetcher,
    );

    const d = data?.details;

    return (
        <Modal opened onClose={onClose} title={`${studentName} - ${batchName}`} size="560px" placement="drawer">
            {isLoading ? (
                <div className="flex justify-center py-8">
                    <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            ) : !data?.success ? (
                <div className="flex flex-col items-center gap-1 py-8">
                    <Plug1 size={28} style={{ color: "#94A3B8" }} />
                    <p className="text-sm font-medium text-center" style={{ color: c.textPrimary }}>Couldn&apos;t reach the payment gateway</p>
                    <p className="text-xs text-center" style={{ color: c.textMuted, maxWidth: 320 }}>
                        {data?.error || "The request to the payment gateway failed. Try again in a moment."}
                    </p>
                </div>
            ) : data.gatewayUnavailable ? (
                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-center gap-1.5 py-2">
                        <Plug1 size={22} style={{ color: "#94A3B8" }} />
                        <p className="text-sm font-medium" style={{ color: c.textPrimary }}>Live gateway details unavailable</p>
                    </div>
                    <p className="text-xs text-center" style={{ color: c.textMuted }}>
                        This payment isn&apos;t recognized by the currently connected gateway account - most likely it was recorded under a different or since-rotated API key. Showing what&apos;s saved on our side instead.
                    </p>

                    <Divider label="On record" />
                    <CopyableRow label="Payment ID" value={data.fallback.id} />
                    {data.fallback.orderId && <CopyableRow label="Order ID" value={data.fallback.orderId} />}
                    <Row label="Amount" value={`₹${data.fallback.amount.toLocaleString("en-IN")}`} />
                    <div className="flex items-center justify-between gap-3">
                        <span className="text-sm" style={{ color: c.textMuted }}>Status</span>
                        <Badge color="#64748B">{data.fallback.status}</Badge>
                    </div>
                    <Row label="Created" value={new Date(data.fallback.createdAt).toLocaleString()} />
                    {data.fallback.paidAt && <Row label="Paid at" value={new Date(data.fallback.paidAt).toLocaleString()} />}
                </div>
            ) : (
                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <Badge color={data.testMode ? colors.secondary : colors.success}>
                            {data.testMode ? "TEST MODE" : "LIVE MODE"}
                        </Badge>
                        {d && (
                            <Badge color={d.captured ? colors.success : colors.danger}>
                                {d.status}
                            </Badge>
                        )}
                    </div>

                    {!data.hasRazorpayPayment ? (
                        <p className="text-sm text-center py-4" style={{ color: c.textMuted }}>
                            No Razorpay payment has been made for this record yet (still pending/never attempted).
                        </p>
                    ) : (
                        <>
                            <Divider label="Razorpay identifiers" />
                            <CopyableRow label="Payment ID" value={d.id} />
                            <Row label="Amount" value={`₹${d.amount.toLocaleString("en-IN")}`} />
                            {d.amountRefunded > 0 && <Row label="Refunded" value={`₹${d.amountRefunded.toLocaleString("en-IN")}`} />}
                            <Row label="Paid at" value={new Date(d.createdAt).toLocaleString()} />

                            <Divider label="Payment method" />
                            <Row label="Method" value={d.method ? d.method.toUpperCase() : "-"} />
                            {d.vpa && <Row label="UPI ID" value={d.vpa} mono />}
                            {d.bank && <Row label="Bank" value={d.bank} />}
                            {d.wallet && <Row label="Wallet" value={d.wallet} />}
                            {d.card && (
                                <>
                                    <Row label="Card" value={`${d.card.network} •••• ${d.card.last4}`} />
                                    <Row label="Card type" value={`${d.card.type}${d.card.issuer ? ` · ${d.card.issuer}` : ""}`} />
                                </>
                            )}

                            <Divider label="Collected by Razorpay" />
                            <Row label="Email" value={d.email || "-"} />
                            <Row label="Contact" value={d.contact || "-"} />

                            {(d.fee != null || d.tax != null) && (
                                <>
                                    <Divider label="Fees" />
                                    {d.fee != null && <Row label="Razorpay fee" value={`₹${d.fee.toLocaleString("en-IN")}`} />}
                                    {d.tax != null && <Row label="Tax (GST)" value={`₹${d.tax.toLocaleString("en-IN")}`} />}
                                </>
                            )}

                            {d.errorCode && (
                                <>
                                    <Divider label="Error" />
                                    <p className="text-xs" style={{ color: colors.danger }}>{d.errorCode}: {d.errorDescription}</p>
                                </>
                            )}
                        </>
                    )}
                </div>
            )}
        </Modal>
    );
}
