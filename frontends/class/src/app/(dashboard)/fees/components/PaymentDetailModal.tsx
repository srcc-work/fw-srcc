"use client";

import useSWR from "swr";
import { Modal } from "@/components/ui/Modal";
import { Chip, PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { apiFetch } from "@/lib/portal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface RazorpayDetails {
    id: string;
    status: string;
    method: string | null;
    amount: number;
    amountRefunded: number;
    captured: boolean;
    fee: number | null;
    tax: number | null;
    createdAt: string;
    bank: string | null;
    wallet: string | null;
    vpa: string | null;
    card: { last4: string; network: string; type: string; issuer: string | null } | null;
    errorCode: string | null;
    errorDescription: string | null;
}

interface DetailsResponse {
    success: boolean;
    error?: string;
    hasRazorpayPayment?: boolean;
    details?: RazorpayDetails;
    gatewayUnavailable?: boolean;
    gatewayError?: string;
    fallback?: { id: string; orderId: string | null; amount: number; status: string; createdAt: string; paidAt: string | null };
}

function fmtDate(d: string | null) {
    return d ? new Date(d).toLocaleString([], { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
}

function methodLabel(details: RazorpayDetails) {
    switch (details.method) {
        case "card":
            return details.card ? `Card · ${details.card.network} ${details.card.type} •••• ${details.card.last4}` : "Card";
        case "upi":
            return details.vpa ? `UPI · ${details.vpa}` : "UPI";
        case "netbanking":
            return details.bank ? `Netbanking · ${details.bank}` : "Netbanking";
        case "wallet":
            return details.wallet ? `Wallet · ${details.wallet}` : "Wallet";
        default:
            return details.method || "Unknown method";
    }
}

interface PaymentDetailModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    detailsUrl: string;
    local: {
        label: string;
        subtitle?: string;
        amount: number;
        status: string;
        createdAt: string | null;
        paidAt: string | null;
    };
}

export function PaymentDetailModal({ opened, onClose, token, detailsUrl, local }: PaymentDetailModalProps) {
    const { data, isLoading, error } = useSWR<DetailsResponse>(opened && token ? [detailsUrl, token] : null, swrFetcher);

    return (
        <Modal opened={opened} onClose={onClose} title="Payment details" size="sm">
            <div className="flex flex-col gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="font-bold text-sm text-slate-900 dark:text-white">{local.label}</p>
                            {local.subtitle && <p className="text-xs text-slate-500 mt-0.5">{local.subtitle}</p>}
                        </div>
                        <Chip tone={PAYMENT_STATUS_TONE[local.status] ?? "neutral"}>{local.status}</Chip>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-slate-500">Amount</span>
                        <span className="text-right font-semibold text-slate-900 dark:text-white">₹{local.amount.toLocaleString("en-IN")}</span>
                        <span className="text-slate-500">Created</span>
                        <span className="text-right text-slate-700 dark:text-slate-300">{fmtDate(local.createdAt)}</span>
                        <span className="text-slate-500">Paid on</span>
                        <span className="text-right text-slate-700 dark:text-slate-300">{fmtDate(local.paidAt)}</span>
                    </div>
                </div>

                <div>
                    <p className="font-semibold text-xs uppercase tracking-wide text-slate-500 mb-2">Razorpay</p>

                    {isLoading ? (
                        <div className="flex justify-center py-6">
                            <span className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                        </div>
                    ) : error || !data?.success ? (
                        <p className="text-xs text-rose-600 dark:text-rose-400 py-2">
                            Couldn&apos;t load Razorpay details. {data?.error || "Try again shortly."}
                        </p>
                    ) : data.hasRazorpayPayment === false ? (
                        <p className="text-xs text-slate-500 py-2">Recorded manually — no Razorpay data for this payment.</p>
                    ) : data.gatewayUnavailable ? (
                        <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-900/10 p-3 flex flex-col gap-1.5">
                            <p className="text-xs text-amber-800 dark:text-amber-400 font-medium">Razorpay lookup unavailable right now</p>
                            <p className="text-[11px] text-amber-700/80 dark:text-amber-400/70">{data.gatewayError}</p>
                            {data.fallback && (
                                <p className="text-[11px] text-slate-500 mt-1">Payment ID: {data.fallback.id}</p>
                            )}
                        </div>
                    ) : data.details ? (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-2.5 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Method</span>
                                <span className="font-semibold text-slate-900 dark:text-white">{methodLabel(data.details)}</span>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Captured</span>
                                <span className="font-semibold text-slate-900 dark:text-white">{data.details.captured ? "Yes" : "No"}</span>
                            </div>
                            {data.details.amountRefunded > 0 && (
                                <div className="flex items-center justify-between">
                                    <span className="text-slate-500">Refunded</span>
                                    <span className="font-semibold text-slate-900 dark:text-white">₹{data.details.amountRefunded.toLocaleString("en-IN")}</span>
                                </div>
                            )}
                            <div className="flex items-center justify-between">
                                <span className="text-slate-500">Gateway status</span>
                                <span className="font-semibold text-slate-900 dark:text-white capitalize">{data.details.status}</span>
                            </div>
                            {(data.details.errorCode || data.details.errorDescription) && (
                                <div className="rounded-lg bg-rose-50 dark:bg-rose-900/10 border border-rose-200 dark:border-rose-900/40 p-2.5 mt-1">
                                    <p className="text-rose-700 dark:text-rose-400 font-semibold">{data.details.errorCode || "Failed"}</p>
                                    {data.details.errorDescription && (
                                        <p className="text-rose-600/80 dark:text-rose-400/70 mt-0.5">{data.details.errorDescription}</p>
                                    )}
                                </div>
                            )}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                                <span className="text-slate-500">Razorpay payment ID</span>
                                <span className="font-mono text-[11px] text-slate-500">{data.details.id}</span>
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
        </Modal>
    );
}
