"use client";

import { useEffect, useMemo, useState } from "react";
import { getApiBaseUrl, supabase } from "@/lib/portal";
import {
    IconHistory,
    IconAlertCircle,
    IconUserPlus,
    IconBook,
    IconVideo,
    IconChecklist,
    IconSearch,
} from "@tabler/icons-react";
import { Paper, Text, Group, TextInput, Stack, type MantineColor } from "@mantine/core";
import { PageShell } from "@/components/PageShell";
import { Timeline, type TimelineItemDef } from "@/components/ui/Timeline";

interface AuditLog {
    id: string;
    action: string;
    message: string;
    metadata: any;
    createdAt: string;
    userFullName: string | null;
    userEmail: string | null;
}

const ACTION_COLOR: Record<string, MantineColor> = {
    USER_REGISTERED: "teal",
    COURSE_CREATED: "ocean",
    CLASS_CREATED: "grape",
    EXAM_SUBMITTED: "yellow",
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
                    <IconUserPlus size={18} className="text-[var(--success)]" />
                );
            case "COURSE_CREATED":
                return <IconBook size={18} className="text-[var(--primary)]" />;
            case "CLASS_CREATED":
                return <IconVideo size={18} className="text-purple-500" />;
            case "EXAM_SUBMITTED":
                return <IconChecklist size={18} className="text-amber-500" />;
            default:
                return <IconAlertCircle size={18} className="text-gray-500" />;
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
        dotColor: ACTION_COLOR[log.action] || "gray",
        content: (
            <Stack gap={2}>
                <Group gap={8} wrap="nowrap">
                    {getActionIcon(log.action)}
                    <Text fw={600} size="sm">
                        {getActionLabel(log.action)}
                    </Text>
                </Group>
                <Text size="sm" c="dimmed">
                    {log.message}
                </Text>
                <Text size="xs" c="dimmed">
                    {log.userFullName ? `${log.userFullName} · ${log.userEmail}` : "System"}
                </Text>
            </Stack>
        ),
    }));

    if (loading) {
        return (
            <PageShell title="Audit Logs" icon={<IconHistory size={20} />}>
                <div className="flex justify-center items-center h-64">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                </div>
            </PageShell>
        );
    }

    return (
        <PageShell title="Audit Logs" icon={<IconHistory size={20} />}>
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
                            leftSection={<IconSearch size={16} />}
                            value={search}
                            onChange={(e) => setSearch(e.currentTarget.value)}
                            maw={360}
                        />
                        <Paper
                            radius="lg"
                            p="xl"
                            style={{ border: "1px solid var(--border)", backgroundColor: "var(--surface-card)" }}
                        >
                            <Timeline items={timelineItems} emptyMessage="No logs match your search." />
                        </Paper>
                    </>
                )}
            </div>
        </PageShell>
    );
}
