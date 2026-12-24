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

    const rows: [string, React.ReactNode][] = [
        ["Amount", `₹${local.amount.toLocaleString("en-IN")}`],
        ["Created", fmtDate(local.createdAt)],
        ["Paid on", fmtDate(local.paidAt)],
    ];

    return (
        <Modal opened={opened} onClose={onClose} title="Payment details" size="sm">
            <div className="flex flex-col gap-6">
                <section>
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-base font-semibold text-[#11224E] dark:text-white">{local.label}</p>
                            {local.subtitle && <p className="mt-0.5 text-xs text-slate-500">{local.subtitle}</p>}
                        </div>
                        <Chip tone={PAYMENT_STATUS_TONE[local.status] ?? "neutral"}>{local.status}</Chip>
                    </div>
                    <dl className="mt-4 divide-y divide-slate-100 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {rows.map(([k, v]) => (
                            <div key={k} className="flex items-center justify-between py-2.5 text-sm">
                                <dt className="text-slate-500">{k}</dt>
                                <dd className="font-semibold text-slate-900 dark:text-white">{v}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Razorpay</h3>

                    {isLoading ? (
                        <div className="flex justify-center py-6">
                            <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                        </div>
                    ) : error || !data?.success ? (
                        <p className="py-2 text-xs text-red-600">Couldn&apos;t load Razorpay details. {data?.error || "Try again shortly."}</p>
                    ) : data.hasRazorpayPayment === false ? (
                        <p className="py-2 text-xs text-slate-500">Recorded manually — no Razorpay data for this payment.</p>
                    ) : data.gatewayUnavailable ? (
                        <div className="border-y border-slate-200 py-3 dark:border-slate-800">
                            <p className="text-xs font-semibold text-amber-600">Razorpay lookup unavailable right now</p>
                            <p className="mt-1 text-xs text-slate-500">{data.gatewayError}</p>
                            {data.fallback && <p className="mt-1 text-xs text-slate-500">Payment ID: {data.fallback.id}</p>}
                        </div>
                    ) : data.details ? (
                        <dl className="divide-y divide-slate-100 border-y border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
                            <div className="flex items-center justify-between py-2.5">
                                <dt className="text-slate-500">Method</dt>
                                <dd className="font-semibold text-slate-900 dark:text-white">{methodLabel(data.details)}</dd>
                            </div>
                            <div className="flex items-center justify-between py-2.5">
                                <dt className="text-slate-500">Captured</dt>
                                <dd className="font-semibold text-slate-900 dark:text-white">{data.details.captured ? "Yes" : "No"}</dd>
                            </div>
                            {data.details.amountRefunded > 0 && (
                                <div className="flex items-center justify-between py-2.5">
                                    <dt className="text-slate-500">Refunded</dt>
                                    <dd className="font-semibold text-slate-900 dark:text-white">₹{data.details.amountRefunded.toLocaleString("en-IN")}</dd>
                                </div>
                            )}
                            <div className="flex items-center justify-between py-2.5">
                                <dt className="text-slate-500">Gateway status</dt>
                                <dd className="font-semibold capitalize text-slate-900 dark:text-white">{data.details.status}</dd>
                            </div>
                            {(data.details.errorCode || data.details.errorDescription) && (
                                <div className="py-2.5">
                                    <p className="font-semibold text-red-600">{data.details.errorCode || "Failed"}</p>
                                    {data.details.errorDescription && <p className="mt-0.5 text-xs text-red-600">{data.details.errorDescription}</p>}
                                </div>
                            )}
                            <div className="flex items-center justify-between py-2.5">
                                <dt className="text-slate-500">Payment ID</dt>
                                <dd className="font-mono text-xs text-slate-500">{data.details.id}</dd>
                            </div>
                        </dl>
                    ) : null}
                </section>
            </div>
        </Modal>
    );
}
