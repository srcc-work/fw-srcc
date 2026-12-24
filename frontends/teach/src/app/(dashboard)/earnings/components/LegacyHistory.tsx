"use client";
import { useScreen } from "@/hooks/useScreen";
import { } from "react";
import useSWR from "swr";
import { Chip } from "@/components/ui/Chip";
import { apiFetch } from "@/lib/portal";
import { formatCurrency, formatDate } from "@/modules/teacher/components";
import PaymentDetailModal from "./PaymentDetailModal";

type PaymentRow = {
    id: string;
    batchName: string;
    period: string;
    requestedAmount: number;
    approvedAmount: number | null;
    status: "requested" | "approved" | "paid" | "rejected" | "failed";
    requestedAt: string;
};

const TONE: Record<PaymentRow["status"], "warning" | "info" | "success" | "danger"> = {
    requested: "warning", approved: "info", paid: "success", rejected: "danger", failed: "danger",
};

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

// Pre-payroll per-batch payment requests, read-only. Renders nothing when the
// teacher never had any, so new teachers don't see a dead section.
export default function LegacyHistory({ token }: { token: string }) {
    const { data } = useSWR(["/teacher/payments", token], fetcher);
    const [openId, setOpenId] = useScreen<string | null>("payment", null, (id) => id);
    const history: PaymentRow[] = data?.payments || [];
    if (history.length === 0) return null;

    return (
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)] overflow-hidden">
            <div className="p-5 border-b border-[var(--border)]">
                <h2 className="text-base font-semibold">Earlier payments</h2>
                <p className="text-xs text-[var(--text-muted)]">Per-batch payments from before monthly payslips.</p>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] text-sm">
                    <tbody>
                        {history.map((p) => (
                            <tr key={p.id} className="border-t first:border-t-0 border-[var(--border)] hover:bg-[var(--surface)] cursor-pointer" onClick={() => setOpenId(p.id)}>
                                <td className="px-5 py-3 font-semibold">{p.batchName}</td>
                                <td className="px-5 py-3 text-xs text-[var(--text-muted)]">{p.period} · requested {formatDate(p.requestedAt)}</td>
                                <td className="px-5 py-3 text-right font-semibold">{formatCurrency(p.approvedAmount ?? p.requestedAmount)}</td>
                                <td className="px-5 py-3 text-right"><Chip tone={TONE[p.status]}>{p.status}</Chip></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {openId && <PaymentDetailModal token={token} paymentId={openId} onClose={() => setOpenId(null)} />}
        </section>
    );
}
