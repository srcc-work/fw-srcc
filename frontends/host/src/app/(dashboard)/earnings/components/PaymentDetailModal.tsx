"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Modal, Text as MText, Loader, Button, Divider } from "@mantine/core";
import { IconFileInvoice, IconReceipt, IconPrinter } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { formatCurrency, formatDate } from "@/modules/teacher/components";

type PaymentDetail = {
    id: string;
    batchName: string;
    periodStart: string;
    periodEnd: string;
    classesCompleted: number;
    requestedAmount: number;
    approvedAmount: number | null;
    adminNotes: string | null;
    status: "requested" | "approved" | "paid" | "rejected" | "failed";
    rejectionReason: string | null;
    requestedAt: string;
    paidAt: string | null;
    proofUrl: string | null;
    transactionId: string | null;
};

type Invoice = {
    invoiceNumber: string;
    teacherName: string;
    batchName: string;
    periodStart: string;
    periodEnd: string;
    classesCompleted: number;
    amount: number;
    paidAt: string;
    transactionId: string | null;
};

const STATUS_COLOR: Record<PaymentDetail["status"], string> = {
    requested: "yellow",
    approved: "blue",
    paid: "teal",
    rejected: "red",
    failed: "red",
};
const STATUS_LABEL: Record<PaymentDetail["status"], string> = {
    requested: "Requested — awaiting review",
    approved: "Approved — payout in progress",
    paid: "Paid",
    rejected: "Rejected",
    failed: "Payout failed",
};

export default function PaymentDetailModal({
    token,
    paymentId,
    onClose,
}: {
    token: string;
    paymentId: string;
    onClose: () => void;
}) {
    const [payment, setPayment] = useState<PaymentDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [invoice, setInvoice] = useState<Invoice | null>(null);
    const [showInvoice, setShowInvoice] = useState(false);
    const [invoiceLoading, setInvoiceLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        apiFetch(`/teacher/payments/${paymentId}`, token)
            .then((res) => { if (!cancelled && res.success) setPayment(res.payment); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [paymentId, token]);

    const openInvoice = async () => {
        setShowInvoice(true);
        if (invoice) return;
        setInvoiceLoading(true);
        try {
            const res = await apiFetch(`/teacher/payments/${paymentId}/invoice`, token);
            if (res.success) setInvoice(res.invoice);
        } finally {
            setInvoiceLoading(false);
        }
    };

    return (
        <Modal opened onClose={onClose} title="Payment details" size={showInvoice ? "lg" : "md"}>
            {loading || !payment ? (
                <div className="flex justify-center py-10"><Loader size="sm" /></div>
            ) : showInvoice ? (
                <div className="flex flex-col gap-4">
                    {invoiceLoading || !invoice ? (
                        <div className="flex justify-center py-10"><Loader size="sm" /></div>
                    ) : (
                        <>
                            <InvoiceTemplate invoice={invoice} />
                            <div className="flex justify-between gap-2 print:hidden">
                                <Button variant="subtle" onClick={() => setShowInvoice(false)}>Back</Button>
                                <Button leftSection={<IconPrinter size={16} />} onClick={() => window.print()}>
                                    Print / Save as PDF
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <MText fw={700} size="lg" style={{ minWidth: 0 }} truncate>{payment.batchName}</MText>
                        <StatusPill color={STATUS_COLOR[payment.status]}>{STATUS_LABEL[payment.status]}</StatusPill>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <MText size="xs" c="dimmed">Period</MText>
                            <MText size="sm" fw={600}>{formatDate(payment.periodStart)} – {formatDate(payment.periodEnd)}</MText>
                        </div>
                        <div>
                            <MText size="xs" c="dimmed">Classes completed</MText>
                            <MText size="sm" fw={600}>{payment.classesCompleted}</MText>
                        </div>
                        <div>
                            <MText size="xs" c="dimmed">Requested</MText>
                            <MText size="sm" fw={600}>{formatDate(payment.requestedAt)}</MText>
                        </div>
                        {payment.paidAt ? (
                            <div>
                                <MText size="xs" c="dimmed">Paid</MText>
                                <MText size="sm" fw={600}>{formatDate(payment.paidAt)}</MText>
                            </div>
                        ) : null}
                    </div>

                    <Divider />

                    <div className="flex items-center justify-between">
                        <MText size="sm" c="dimmed">Amount</MText>
                        {payment.approvedAmount !== null && payment.approvedAmount !== payment.requestedAmount ? (
                            <div className="text-right">
                                <MText size="xs" c="dimmed" td="line-through">You requested {formatCurrency(payment.requestedAmount)}</MText>
                                <MText size="lg" fw={700}>{formatCurrency(payment.approvedAmount)}</MText>
                            </div>
                        ) : (
                            <MText size="lg" fw={700}>{formatCurrency(payment.approvedAmount ?? payment.requestedAmount)}</MText>
                        )}
                    </div>

                    {payment.adminNotes ? (
                        <div className="rounded-lg bg-[var(--surface)] p-3">
                            <MText size="xs" fw={600} c="dimmed" mb={2}>Admin note</MText>
                            <MText size="sm">{payment.adminNotes}</MText>
                        </div>
                    ) : null}

                    {payment.status === "rejected" && payment.rejectionReason ? (
                        <MText size="sm" c="red">Rejected: {payment.rejectionReason}</MText>
                    ) : null}
                    {payment.status === "failed" && payment.rejectionReason ? (
                        <MText size="sm" c="red">Payout failed: {payment.rejectionReason}</MText>
                    ) : null}

                    {payment.status === "paid" && payment.transactionId ? (
                        <div className="flex items-center justify-between">
                            <MText size="xs" c="dimmed">Transaction ID</MText>
                            <MText size="sm" style={{ fontFamily: "monospace" }}>{payment.transactionId}</MText>
                        </div>
                    ) : null}

                    {payment.proofUrl ? (
                        <Button
                            variant="light"
                            leftSection={<IconReceipt size={16} />}
                            component="a"
                            href={payment.proofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            View proof of payment
                        </Button>
                    ) : null}

                    {payment.status === "paid" ? (
                        <Button leftSection={<IconFileInvoice size={16} />} onClick={openInvoice}>
                            Download invoice
                        </Button>
                    ) : null}
                </div>
            )}
        </Modal>
    );
}

// A print-first layout (@media print rules make this the only thing visible
// when the browser's print dialog opens) styled as an actual letterhead
// document rather than a bare data dump — logo/company block, an itemized
// line matching how the payout was actually computed (period + classes
// completed, not just a lump sum), and a footer disclosing this is
// system-generated so it reads as an authentic receipt, not a screenshot.
function StatusPill({ color, children }: { color: string; children: ReactNode }) {
    return (
        <span
            style={{
                display: "inline-block",
                flexShrink: 0,
                whiteSpace: "normal",
                wordBreak: "break-word",
                lineHeight: 1.3,
                borderRadius: 999,
                padding: "6px 14px",
                fontSize: 13,
                fontWeight: 600,
                background: `var(--mantine-color-${color}-light)`,
                color: `var(--mantine-color-${color}-light-color)`,
            }}
        >
            {children}
        </span>
    );
}

function InvoiceTemplate({ invoice }: { invoice: Invoice }) {
    return (
        <>
            <style>{`
                @media print {
                    body * { visibility: hidden; }
                    #invoice-print-area, #invoice-print-area * { visibility: visible; }
                    #invoice-print-area { position: absolute; top: 0; left: 0; width: 100%; }
                }
            `}</style>
            <div id="invoice-print-area" className="bg-white text-slate-900 p-8 rounded-lg border border-slate-200">
                <div className="flex items-start justify-between pb-6 border-b-2 border-slate-900">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-md bg-white flex items-center justify-center shrink-0 border border-slate-200">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src="/logo.png" alt="" className="w-9 h-9 object-contain" />
                        </div>
                        <div>
                            <div className="text-lg font-extrabold tracking-tight">Flextudy Pvt. Ltd.</div>
                            <div className="text-[11px] text-slate-500">Gandhi Maidan, Patna, Bihar 800001, India</div>
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Payout Invoice</div>
                        <div className="text-sm font-mono font-semibold">{invoice.invoiceNumber}</div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-6 py-6">
                    <div>
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">Paid to</div>
                        <div className="text-sm font-semibold">{invoice.teacherName}</div>
                    </div>
                    <div className="text-right">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">Date paid</div>
                        <div className="text-sm font-semibold">{formatDate(invoice.paidAt)}</div>
                    </div>
                    {invoice.transactionId ? (
                        <div className="col-span-2 -mt-2">
                            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">Transaction ID</div>
                            <div className="text-sm font-mono">{invoice.transactionId}</div>
                        </div>
                    ) : null}
                </div>

                <table className="w-full text-sm border-collapse">
                    <thead>
                        <tr className="border-b border-slate-300">
                            <th className="text-left font-bold uppercase text-[10px] tracking-wide text-slate-500 py-2">Description</th>
                            <th className="text-left font-bold uppercase text-[10px] tracking-wide text-slate-500 py-2">Period</th>
                            <th className="text-right font-bold uppercase text-[10px] tracking-wide text-slate-500 py-2">Amount</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr className="border-b border-slate-100">
                            <td className="py-3 align-top">
                                <div className="font-semibold">{invoice.batchName}</div>
                                <div className="text-[11px] text-slate-500">{invoice.classesCompleted} class{invoice.classesCompleted === 1 ? "" : "es"} completed</div>
                            </td>
                            <td className="py-3 align-top text-[12px] text-slate-600">
                                {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
                            </td>
                            <td className="py-3 align-top text-right font-semibold">{formatCurrency(invoice.amount)}</td>
                        </tr>
                    </tbody>
                </table>

                <div className="flex justify-end pt-4">
                    <div className="w-56 flex flex-col gap-1">
                        <div className="flex justify-between text-sm">
                            <span className="text-slate-500">Total paid</span>
                            <span className="font-bold text-base">{formatCurrency(invoice.amount)}</span>
                        </div>
                    </div>
                </div>

                <div className="mt-8 pt-4 border-t border-slate-200 text-[10px] text-slate-400 leading-relaxed">
                    This is a system-generated payout invoice from Flextudy and does not require a signature.
                    Generated on {formatDate(new Date().toISOString())}.
                </div>
            </div>
        </>
    );
}
