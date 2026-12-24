"use client";
import { Paged } from "@/components/ui/Pager";
import { useState } from "react";
import { CalendarTime } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { TextInput, Textarea } from "@/components/ui/FormFields";
import { useTeacherAction, useTeacherData } from "@/hooks/useTeacherApi";
import { dateRangeLabel, fmtDateTime, isoToday } from "@/lib/format";

const STATUS: Record<string, [string, ChipTone]> = { PENDING: ["Waiting for approval", "warning"], APPROVED: ["Approved", "success"], REJECTED: ["Not approved", "danger"], CANCELLED: ["Cancelled", "neutral"] };

export default function LeavePage() {
    const { data, isLoading, mutate } = useTeacherData("/teacher/leaves");
    const { run, busy } = useTeacherAction();
    const [f, setF] = useState({ startDate: isoToday(), endDate: isoToday(), reason: "" });
    const leaves: any[] = data?.leaves ?? [];
    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        if (await run("POST", "/teacher/leaves", f, "Request sent to the office.")) { setF({ ...f, reason: "" }); mutate(); }
    };
    return (
        <PageShell title="Leave" icon={<CalendarTime size={20} />}>
            <div className="mx-auto grid w-full max-w-[1280px] items-start gap-6 p-4 sm:p-6 lg:grid-cols-[340px_1fr]">
                <form onSubmit={send} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                    <h2 className="font-semibold">Ask for leave</h2>
                    <div className="grid grid-cols-2 gap-3"><TextInput label="From" type="date" value={f.startDate} onChange={(v) => setF({ ...f, startDate: v, endDate: f.endDate < v ? v : f.endDate })} /><TextInput label="To" type="date" value={f.endDate} onChange={(endDate) => setF({ ...f, endDate })} /></div>
                    <Textarea label="Reason" value={f.reason} onChange={(reason) => setF({ ...f, reason })} />
                    <Button type="submit" loading={busy} disabled={!f.reason.trim()}>Send request</Button>
                    <p className="text-xs text-slate-600 dark:text-slate-300">The office arranges a substitute or a make-up class and tells your students.</p>
                </form>
                <section>
                    <h2 className="mb-3 font-semibold">Your requests</h2>
                    {isLoading ? <p className="text-sm text-slate-500">Loading...</p> : leaves.length === 0 ? <p className="text-sm text-slate-500">You have not asked for leave yet.</p> : (
                        <Paged rows={leaves} size={10}>{(leaves) => (
                        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {leaves.map((l) => (
                                <li key={l.id} className="px-5 py-4">
                                    <div className="flex flex-wrap items-center gap-3"><p className="flex-1 font-semibold">{dateRangeLabel(l.startDate, l.endDate)}</p><Chip tone={STATUS[l.status][1]}>{STATUS[l.status][0]}</Chip>
                                        {l.status === "PENDING" && <Button size="sm" variant="outline" color="red" disabled={busy} onClick={async () => { if (await run("POST", `/teacher/leaves/${l.id}/cancel`, {}, "Request cancelled.")) mutate(); }}>Cancel</Button>}</div>
                                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{l.reason}{l.status === "APPROVED" ? ` (${l.isPaid ? "paid" : "unpaid"})` : ""}</p>
                                    {l.reviewNote && <p className="mt-1 text-sm">Office: {l.reviewNote}</p>}
                                    {l.classes.length > 0 && <p className="mt-1 text-sm">Classes still with you: {l.classes.map((c: any) => `${c.title}, ${fmtDateTime(c.scheduledFor)}`).join("; ")}</p>}
                                </li>
                            ))}
                        </ul>
                        )}</Paged>
                    )}
                </section>
            </div>
        </PageShell>
    );
}
