"use client";

import { useEffect, useMemo, useState } from "react";
import { getApiBaseUrl, supabase } from "@/lib/portal";
import { Reload, ErrorCircle1, UserMultiple1, Book4, Video, DoubleCheckMark, Search1 } from "@tailgrids/icons";
import { TextInput } from "@/components/ui/FormFields";
import { Timeline, type TimelineItemDef } from "@/components/ui/Timeline";
import { resolveChartColor } from "@/lib/chartColors";

interface AuditLog {
    id: string;
    action: string;
    message: string;
    metadata: any;
    createdAt: string;
    userFullName: string | null;
    userEmail: string | null;
}

const ACTION_COLOR: Record<string, string> = {
    USER_REGISTERED: resolveChartColor("teal.6"),
    COURSE_CREATED: resolveChartColor("ocean.6"),
    CLASS_CREATED: resolveChartColor("grape.6"),
    EXAM_SUBMITTED: resolveChartColor("yellow.6"),
};

export default function AuditLogsPage() {
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    useEffect(() => {
        const fetchLogs = async () => {
            try {
                const {
                    data: { session },
                } = await supabase.getSession();
                if (!session) return;
                const res = await fetch(getApiBaseUrl() + "/admin/audit-logs", {
                    headers: {
                        Authorization: `Bearer ${session.access_token}`,
                    },
                });
                const data = await res.json();
                if (data.success) {
                    setLogs(data.logs);
                } else {
                    setError(data.error || "Failed to fetch logs");
                }
            } catch (err: any) {
                setError(err.message);
            } finally {
                setLoading(false);
            }
        };
        fetchLogs();
    }, []);

    const getActionIcon = (action: string) => {
        switch (action) {
            case "USER_REGISTERED":
                return (
                    <UserMultiple1 size={18} className="text-[var(--success)]" />
                );
            case "COURSE_CREATED":
                return <Book4 size={18} className="text-[var(--primary)]" />;
            case "CLASS_CREATED":
                return <Video size={18} className="text-purple-500" />;
            case "EXAM_SUBMITTED":
                return <DoubleCheckMark size={18} className="text-amber-500" />;
            default:
                return <ErrorCircle1 size={18} className="text-gray-500" />;
        }
    };

    const getActionLabel = (action: string) => {
        return action
            .split("_")
            .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
            .join(" ");
    };

    const filteredLogs = useMemo(() => {
        if (!search.trim()) return logs;
        const q = search.toLowerCase();
        return logs.filter(
            (l) =>
                l.message.toLowerCase().includes(q) ||
                getActionLabel(l.action).toLowerCase().includes(q) ||
                (l.userFullName || "").toLowerCase().includes(q) ||
                (l.userEmail || "").toLowerCase().includes(q),
        );
    }, [logs, search]);

    const timelineItems: TimelineItemDef[] = filteredLogs.map((log) => ({
        id: log.id,
        time: new Date(log.createdAt).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        }),
        dotColor: ACTION_COLOR[log.action] || "#64748B",
        content: (
            <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                    {getActionIcon(log.action)}
                    <span className="font-semibold text-sm">
                        {getActionLabel(log.action)}
                    </span>
                </div>
                <p className="text-sm text-slate-500">
                    {log.message}
                </p>
                <p className="text-xs text-slate-500">
                    {log.userFullName ? `${log.userFullName} · ${log.userEmail}` : "System"}
                </p>
            </div>
        ),
    }));

    if (loading) {
        return (
            <div className="w-full">
                <div className="flex justify-center items-center h-64">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full mx-auto max-w-4xl space-y-6">
                {error ? (
                    <div className="bg-[var(--danger)]\/10 p-4 rounded-xl border border-[var(--danger)]\/20 text-[var(--danger)]">
                        {error}
                    </div>
                ) : logs.length === 0 ? (
                    <div className="bg-[var(--surface-card)] p-8 rounded-xl border border-[var(--border)] text-center text-[var(--text-muted)] shadow-sm">
                        No audit logs found. System events will appear here.
                    </div>
                ) : (
                    <>
                        <TextInput
                            placeholder="Search by event, actor, or message..."
                            leftSection={<Search1 size={16} />}
                            value={search}
                            onChange={setSearch}
                            className="max-w-[360px]"
                        />
                        <div
                            className="rounded-2xl p-6"
                            style={{ border: "1px solid var(--border)", backgroundColor: "var(--surface-card)" }}
                        >
                            <Timeline items={timelineItems} emptyMessage="No logs match your search." />
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
