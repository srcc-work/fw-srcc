"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
    Text,
    Button,
    SegmentedControl,
    ThemeIcon,
    Group,
    Stack,
} from "@mantine/core";
import { IconBell, IconBellOff, IconChecks } from "@tabler/icons-react";
import { PageShell } from "@/components/PageShell";
import { useNotifications } from "@/hooks/useNotifications";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";

const ENROLLMENT_TAB_BY_TYPE: Record<string, string> = {
    NEW_DEMO_REQUEST: "demo-requests",
    NEW_BATCH_REQUEST: "demo-requests",
    NEW_BUNDLE_PURCHASE: "pending-approval",
};

export default function NotificationsPage() {
    const { notifications, unreadCount, markAllRead, markRead } = useNotifications();
    const router = useRouter();
    const [filter, setFilter] = useState<"all" | "unread">("all");

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        if (n.category === "CHAT" && n.metadata?.conversationId) {
            router.push(`/chat?convId=${n.metadata.conversationId}`);
        } else if (n.category === "EXAM") {
            router.push(`/exercises`);
        } else if (n.category === "ENROLLMENT") {
            if (n.metadata?.requestId) {
                const tab = ENROLLMENT_TAB_BY_TYPE[n.type];
                router.push(`/batches?highlight=${n.metadata.requestId}${tab ? `&tab=${tab}` : ""}`);
            } else {
                router.push(`/batches`);
            }
        } else if (n.category === "BATCH") {
            router.push(
                n.metadata?.requestId
                    ? `/batches?highlight=${n.metadata.requestId}&tab=change-requests`
                    : `/batches?tab=change-requests`,
            );
        } else if (n.category === "SYSTEM") {
            if (n.metadata?.ticketId) {
                router.push(`/support-tickets?highlight=${n.metadata.ticketId}`);
            } else if (n.metadata?.applicationId) {
                router.push(`/teachers?highlight=${n.metadata.applicationId}`);
            } else if (n.type === "AUDIT_LOG") {
                router.push(`/audit-logs`);
            }
        }
    };

    const visible = useMemo(
        () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
        [notifications, filter],
    );

    return (
        <PageShell
            title="Notifications"
            icon={<IconBell size={20} />}
            actions={
                <Group gap="sm">
                    <SegmentedControl
                        size="xs"
                        value={filter}
                        onChange={(v) => setFilter(v as "all" | "unread")}
                        data={[
                            { label: "All", value: "all" },
                            { label: `Unread${unreadCount > 0 ? ` (${unreadCount})` : ""}`, value: "unread" },
                        ]}
                    />
                    <Button
                        size="xs"
                        variant="light"
                        color="ocean"
                        leftSection={<IconChecks size={14} />}
                        disabled={unreadCount === 0}
                        onClick={markAllRead}
                    >
                        Mark all as read
                    </Button>
                </Group>
            }
        >
            <div className="p-6 max-w-3xl mx-auto w-full">
                {visible.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <ThemeIcon size={56} radius="xl" variant="light" color="gray" className="mb-4">
                            <IconBellOff size={26} />
                        </ThemeIcon>
                        <Text fw={600} className="text-[var(--text-primary)]">
                            {filter === "unread" ? "No unread notifications" : "You're all caught up"}
                        </Text>
                        <Text size="sm" c="dimmed" mt={4}>
                            {filter === "unread"
                                ? "Everything has been read - switch to All to see your history."
                                : "New notifications will show up here."}
                        </Text>
                    </div>
                ) : (
                    <Stack gap="sm">
                        {visible.map((n) => {
                            const meta = notifCategoryMeta(n.category);
                            const Icon = meta.icon;
                            return (
                                <button
                                    key={n.id}
                                    onClick={() => handleNotificationClick(n)}
                                    className={`w-full text-left rounded-2xl border p-4 flex items-start gap-4 transition-colors hover:border-sky-400 dark:hover:border-sky-700 ${
                                        n.read ? "opacity-80" : ""
                                    }`}
                                    style={{
                                        backgroundColor: n.read ? "var(--surface-card)" : "var(--mantine-color-ocean-light)",
                                        borderColor: "var(--border)",
                                    }}
                                >
                                    <ThemeIcon size={40} radius="xl" variant="light" color={meta.color} className="shrink-0">
                                        <Icon size={19} />
                                    </ThemeIcon>
                                    <div className="flex-1 min-w-0">
                                        <Group justify="space-between" gap={8} wrap="nowrap">
                                            <Text fw={700} size="sm" className="text-[var(--text-primary)]">
                                                {n.title}
                                            </Text>
                                            <Text size="xs" c="dimmed" className="shrink-0">
                                                {timeAgo(n.createdAt)}
                                            </Text>
                                        </Group>
                                        <Text size="sm" c="dimmed" mt={4}>
                                            {n.message}
                                        </Text>
                                    </div>
                                    {!n.read && (
                                        <div className="w-2.5 h-2.5 rounded-full bg-sky-600 shrink-0 mt-1.5" />
                                    )}
                                </button>
                            );
                        })}
                    </Stack>
                )}
            </div>
        </PageShell>
    );
}
