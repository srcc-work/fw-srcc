"use client";
import useSWR from "swr";
import { Modal } from "@/components/ui/Modal";
import { Chip, PAYSLIP_STATUS_TONE } from "@/components/ui/Chip";
import { apiFetch } from "@/lib/portal";
import { formatCurrency, formatDate } from "@/modules/teacher/components";
import { LINE_TYPE_LABEL, PAY_TYPE_LABEL, type PayslipDetail } from "./types";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

function Row({ label, value, strong = false, minus = false }: { label: string; value: string; strong?: boolean; minus?: boolean }) {
    return (
        <div className={`flex items-center justify-between gap-4 text-sm ${strong ? "font-semibold pt-2 mt-1 border-t border-[var(--border)]" : ""}`}>
            <span className={strong ? "" : "text-[var(--text-muted)]"}>{label}</span>
            <span className={minus ? "text-red-600" : undefined}>{minus ? "− " : ""}{value}</span>
        </div>
    );
}

export default function PayslipDetailModal({ token, payslipId, onClose }: { token: string; payslipId: string; onClose: () => void }) {
    const { data, isLoading } = useSWR([`/teacher/payslips/${payslipId}`, token], fetcher);
    const p: PayslipDetail | undefined = data?.payslip;

    return (
        <Modal opened onClose={onClose} title={p ? `Payslip · ${p.periodLabel}` : "Payslip"} size="md">
            {isLoading ? (
                <p className="text-sm text-[var(--text-muted)]">Loading payslip...</p>
            ) : !p ? (
                <p className="text-sm text-red-600">{data?.error || "Could not load this payslip."}</p>
            ) : (
                <div className="flex flex-col gap-5">
                    <div className="flex items-center gap-2 flex-wrap">
                        <Chip tone={PAYSLIP_STATUS_TONE[p.status] ?? "neutral"}>{p.status === "FINALIZED" ? "AWAITING PAYMENT" : p.status}</Chip>
                        <span className="text-sm text-[var(--text-muted)]">{PAY_TYPE_LABEL[p.payType]}</span>
                    </div>

                    <section className="flex flex-col gap-2">
                        <p className="text-sm font-semibold">Earnings</p>
                        <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]">
                            {p.payType === "SALARIED" || p.payType === "SESSION" ? (
                                <div className="px-4 py-3 flex justify-between text-sm"><span>{p.payType === "SESSION" ? "Fixed amount for the session" : "Fixed monthly salary"}</span><span className="font-medium">{formatCurrency(p.baseSalary)}</span></div>
                            ) : p.classBreakdown.length === 0 ? (
                                <p className="px-4 py-3 text-sm text-[var(--text-muted)]">No completed classes.</p>
                            ) : (
                                p.classBreakdown.map((b) => (
                                    <div key={b.batchId ?? b.batchName} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                                        <span className="min-w-0 truncate">{b.batchName}</span>
                                        <span className="text-[var(--text-muted)] shrink-0">{p.payType === "PERCENTAGE" ? `${b.rate}% of fees received` : `${b.classes} × ${formatCurrency(b.rate)}`}</span>
                                        <span className="font-medium shrink-0 w-24 text-right">{formatCurrency(b.amount)}</span>
                                    </div>
                                ))
                            )}
                        </div>
                    </section>

                    {p.lines.length > 0 && (
                        <section className="flex flex-col gap-2">
                            <p className="text-sm font-semibold">Adjustments</p>
                            <div className="rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]">
                                {p.lines.map((l) => (
                                    <div key={l.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                                        <div className="min-w-0">
                                            <p className="truncate">{l.label} <span className="text-xs text-[var(--text-muted)]">· {LINE_TYPE_LABEL[l.type]}</span></p>
                                            {l.reason && <p className="text-xs text-[var(--text-muted)] truncate">{l.reason}</p>}
                                        </div>
                                        <span className={`font-medium shrink-0 ${l.type === "DEDUCTION" ? "text-red-600" : ""}`}>{l.type === "DEDUCTION" ? "− " : "+ "}{formatCurrency(l.amount)}</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    <section className="rounded-xl border border-[var(--border)] p-4 flex flex-col gap-1.5">
                        <Row label="Earnings" value={formatCurrency(p.earningsAmount)} />
                        {p.bonusTotal > 0 && <Row label="Bonuses" value={formatCurrency(p.bonusTotal)} />}
                        {p.incentiveTotal > 0 && <Row label="Incentives" value={formatCurrency(p.incentiveTotal)} />}
                        {p.deductionTotal > 0 && <Row label="Deductions" value={formatCurrency(p.deductionTotal)} minus />}
                        <Row label="Net pay" value={formatCurrency(p.netAmount)} strong />
                    </section>

                    {p.status === "PAID" ? (
                        <div className="rounded-xl bg-emerald-600 text-white text-sm p-3">
                            Paid {p.paidAt ? formatDate(p.paidAt) : ""} · ref {p.transactionId}
                            {p.paidNotes && <span className="block opacity-90 mt-0.5">{p.paidNotes}</span>}
                            {p.proofUrl && <a href={p.proofUrl} target="_blank" rel="noreferrer" className="block underline mt-1">View transfer proof</a>}
                        </div>
                    ) : (
                        <p className="text-xs text-[var(--text-muted)]">Payment is sent by the admin by bank/UPI transfer. Make sure your payout details are saved on this page.</p>
                    )}
                </div>
            )}
        </Modal>
    );
}
