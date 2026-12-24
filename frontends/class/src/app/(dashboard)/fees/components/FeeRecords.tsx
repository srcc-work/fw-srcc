"use client";
import { useState } from "react";
import useSWR from "swr";
import { ReceiptPrint, paymentModeLabel, type Receipt } from "@/components/ReceiptPrint";
import { Button } from "@/components/ui/Button";
import { fmtDate, inr } from "@/lib/format";
import { apiFetch } from "@/lib/portal";

const list = "divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800";
/** Deductions given to the student, and a printable receipt for each payment. */
export function FeeRecords({ token }: { token: string }) {
    const { data } = useSWR(token ? ["/student/fee-records", token] : null, ([url, t]: [string, string]) => apiFetch(url, t));
    const [printing, setPrinting] = useState<Receipt | null>(null);
    const credits: any[] = data?.credits ?? [], receipts: Receipt[] = data?.receipts ?? [];
    return (
        <>
            {credits.length > 0 && <section><h2 className="mb-3 text-sm font-semibold">Fee deductions</h2><ul className={list}>{credits.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm"><div><p className="font-medium">{c.reason}</p><p className="text-slate-600 dark:text-slate-300">{fmtDate(c.createdAt)}{c.remaining > 0 ? `, ${inr(c.remaining)} kept for your next fee` : ""}</p></div><strong className="tabular-nums">{inr(-c.amount)}</strong></li>))}</ul></section>}
            {receipts.length > 0 && <section><h2 className="mb-3 text-sm font-semibold">Receipts</h2><ul className={list}>{receipts.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-4 px-4 py-3 text-sm"><div className="min-w-0 flex-1"><p className="font-medium">{r.description}</p><p className="text-slate-600 dark:text-slate-300">{r.number}, {fmtDate(r.issuedAt)}, {paymentModeLabel(r.paymentMode)}</p></div><strong className="tabular-nums">{inr(r.amount)}</strong><Button size="sm" variant="outline" onClick={() => setPrinting(r)}>Print</Button></li>))}</ul></section>}
            {printing && <ReceiptPrint receipt={printing} onDone={() => setPrinting(null)} />}
        </>
    );
}
