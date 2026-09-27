"use client";

import { useEffect, useMemo, useState } from "react";
import { getApiBaseUrl, supabase } from "@/lib/portal";
import { Search1, ClockThree } from "@tailgrids/icons";
import { TextInput } from "@/components/ui/FormFields";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { FilterPills } from "@/components/ui/FilterPills";
import { EmptyState } from "@/components/ui/EmptyState";

interface AuditLog {
    id: string;
    action: string;
    message: string;
    metadata: any;
    createdAt: string;
    userFullName: string | null;
    userEmail: string | null;
}

const ACTION_TONE: Record<string, ChipTone> = {
    USER_REGISTERED: "success",
    COURSE_CREATED: "brand",
    CLASS_CREATED: "info",
    EXAM_SUBMITTED: "warning",
};

const getActionLabel = (action: string) =>
    action
        .split("_")
        .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
        .join(" ");

const dayKey = (iso: string) => new Date(iso).toDateString();

function formatDay(iso: string) {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === today.toDateString()) return "Today";
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** One ledger line: time, event chip, message, actor. */
function LogRow({ log }: { log: AuditLog }) {
    return (
        <li className="grid gap-x-5 gap-y-1 px-5 py-3 sm:grid-cols-[4.5rem_10rem_1fr_14rem] sm:items-start">
            <span className="text-xs font-semibold tabular-nums text-slate-500 sm:pt-0.5">
                {new Date(log.createdAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
            </span>
            <span className="self-start">
                <Chip tone={ACTION_TONE[log.action] ?? "neutral"}>{getActionLabel(log.action)}</Chip>
            </span>
            <p className="min-w-0 break-words text-sm">{log.message}</p>
            <p className="min-w-0 truncate text-xs text-slate-500 sm:pt-0.5 sm:text-right" title={log.userEmail ?? undefined}>
                {log.userFullName ? log.userFullName : "System"}
            </p>
        </li>
    );
}

export default function AuditLogsPage() {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [action, setAction] = useState("ALL");

    useEffect(() => {
        const fetchLogs = async () => {
            try {
                const {
                    data: { session },
                } = await supabase.getSession();
                if (!session) return;
                const res = await fetch(getApiBaseUrl() + "/admin/audit-logs", {
                    headers: { Authorization: `Bearer ${session.access_token}` },
                });
                const data = await res.json();
                if (data.success) setLogs(data.logs);
                else setError(data.error || "Failed to fetch logs");
            } catch (err: any) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };
        fetchLogs();
    }, []);

    const actionOptions = useMemo(() => {
        const counts = new Map<string, number>();
        for (const l of logs) counts.set(l.action, (counts.get(l.action) ?? 0) + 1);
        return [
            { value: "ALL", label: "All", count: logs.length },
            ...Array.from(counts.entries()).map(([value, count]) => ({ value, label: getActionLabel(value), count })),
        ];
    }, [logs]);

    const days = useMemo(() => {
        const q = search.trim().toLowerCase();
        const visible = logs.filter(
            (l) =>
                (action === "ALL" || l.action === action) &&
                (!q ||
                    l.message.toLowerCase().includes(q) ||
                    getActionLabel(l.action).toLowerCase().includes(q) ||
                    (l.userFullName || "").toLowerCase().includes(q) ||
                    (l.userEmail || "").toLowerCase().includes(q)),
        );
        const groups: { key: string; label: string; rows: AuditLog[] }[] = [];
        for (const l of visible) {
            const key = dayKey(l.createdAt);
            const last = groups[groups.length - 1];
            if (last && last.key === key) last.rows.push(l);
            else groups.push({ key, label: formatDay(l.createdAt), rows: [l] });
        }
        return groups;
    }, [logs, search, action]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E]" />
            </div>
        );
    }

    return (
        <div className="w-full">
            <div className="mx-auto w-full max-w-[1100px] space-y-5 p-4 sm:p-6">
                {error ? (
                    <div className="rounded-xl border border-red-200 p-4 text-sm text-red-600">{error}</div>
                ) : logs.length === 0 ? (
                    <EmptyState icon={<ClockThree size={26} />} title="No audit logs yet" description="System events will appear here." />
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <FilterPills options={actionOptions} value={action} onChange={setAction} />
                            <div className="w-full sm:w-80">
                                <TextInput
                                    placeholder="Search event, actor or message..."
                                    leftSection={<Search1 size={16} />}
                                    value={search}
                                    onChange={setSearch}
                                />
                            </div>
                        </div>

                        {days.length === 0 ? (
                            <p className="rounded-2xl border border-slate-200 py-10 text-center text-sm text-slate-500 dark:border-slate-800">
                                No logs match your filters.
                            </p>
                        ) : (
                            days.map((day) => (
                                <section key={day.key}>
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                        {day.label} <span className="ml-1 font-normal">{day.rows.length}</span>
                                    </p>
                                    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                        {day.rows.map((log) => (
                                            <LogRow key={log.id} log={log} />
                                        ))}
                                    </ul>
                                </section>
                            ))
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
