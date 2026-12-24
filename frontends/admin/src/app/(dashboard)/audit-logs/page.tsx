"use client";
import { useState } from "react";
import { ClockThree } from "@tailgrids/icons";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { ListCard } from "@/components/ui/ListCard";
import { Page } from "@/components/workspace/Page";
import { usePagedList } from "@/hooks/usePortalApi";

interface AuditLog { id: string; action: string; message: string; createdAt: string; userFullName: string | null; userEmail: string | null }

const TONE: Record<string, ChipTone> = { USER_REGISTERED: "success", BATCH_CREATED: "brand", CLASS_CREATED: "info", EXAM_SUBMITTED: "warning" };
const eventName = (action: string) => { const s = action.toLowerCase().replaceAll("_", " "); return s[0].toUpperCase() + s.slice(1); };

function dayName(iso: string) {
    const d = new Date(iso), today = new Date(), yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    return d.toDateString() === today.toDateString() ? "Today" : d.toDateString() === yesterday.toDateString() ? "Yesterday" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** Who did what, newest first. Every entry can be reached: the server cuts the log into pages. */
export default function AuditLogsPage() {
    const [action, setAction] = useState<string | null>(null);
    const list = usePagedList<{ logs: AuditLog[]; actionCounts: Record<string, number> }>("/admin/audit-logs", { action }, 30);
    const days: { day: string; rows: AuditLog[] }[] = [];
    for (const log of list.data?.logs ?? []) {
        const day = dayName(log.createdAt), last = days.at(-1);
        if (last?.day === day) last.rows.push(log); else days.push({ day, rows: [log] });
    }
    return (
        <Page>
            <ListCard list={list} bare placeholder="Search message or person" filtered={!!action}
                filters={<Select placeholder="Any event" clearable value={action} onChange={setAction} className="w-full sm:w-64" data={Object.entries(list.data?.actionCounts ?? {}).sort((a, b) => b[1] - a[1]).map(([value, n]) => ({ value, label: `${eventName(value)} (${n})` }))} />}
                empty={<EmptyState icon={<ClockThree />} pose="sleep" title="Nothing recorded yet" description="Important changes appear here with the person who made them." />}>
                <div className="flex flex-col gap-6">
                    {days.map((d) => (
                        <section key={d.day}>
                            <h2 className="mb-2 text-sm font-bold text-[#11224E] dark:text-white">{d.day}</h2>
                            <ul className="raise divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                {d.rows.map((log) => (
                                    <li key={log.id} className="grid grid-cols-1 gap-x-5 gap-y-1 px-5 py-3 sm:grid-cols-[4.5rem_10rem_1fr_14rem] sm:items-start">
                                        <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400 sm:pt-0.5">{new Date(log.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                                        <span><Chip tone={TONE[log.action] ?? "neutral"}>{eventName(log.action)}</Chip></span>
                                        <p className="min-w-0 break-words text-sm">{log.message}</p>
                                        <p className="min-w-0 truncate text-xs text-slate-500 dark:text-slate-400 sm:pt-0.5 sm:text-right" title={log.userEmail ?? undefined}>{log.userFullName ?? "System"}</p>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            </ListCard>
        </Page>
    );
}
