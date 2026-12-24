"use client";
import useSWR from "swr";
import { Chip } from "@/components/ui/Chip";
import { dateRangeLabel, fmtTime, inr, isoToday } from "@/lib/format";
import { apiFetch } from "@/lib/portal";

/** The student's study-room seat. Hidden for students who have never booked one. */
export function StudySeat({ token }: { token: string }) {
    const { data } = useSWR(token ? ["/student/study-bookings", token] : null, ([url, t]: [string, string]) => apiFetch(url, t));
    const rows: any[] = (data?.bookings ?? []).filter((b: any) => b.status === "ACTIVE" && b.endDate >= isoToday());
    if (rows.length === 0) return null;
    return (
        <section>
            <h2 className="mb-2 text-sm font-semibold">Your study room seat</h2>
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                {rows.map((b) => <li key={b.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5"><p className="text-2xl font-bold">{b.seatNumber}</p><div className="flex-1 text-sm"><p className="font-medium">{b.slotName}, {fmtTime(b.startTime)} to {fmtTime(b.endTime)}{b.zone ? `, ${b.zone}` : ""}</p><p className="text-slate-600 dark:text-slate-300">{dateRangeLabel(b.startDate, b.endDate)}</p></div><Chip tone={b.paidAt ? "success" : "warning"}>{b.paidAt ? "Paid" : `${inr(b.feeAmount)} due at the desk`}</Chip></li>)}
            </ul>
        </section>
    );
}
