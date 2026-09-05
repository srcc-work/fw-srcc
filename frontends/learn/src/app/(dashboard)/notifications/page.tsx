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

export default function NotificationsPage() {
    const { notifications, unreadCount, markAllRead, markRead } = useNotifications();
    const router = useRouter();
    const [filter, setFilter] = useState<"all" | "unread">("all");

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        if (n.metadata?.action === "OPEN_NOTES" && n.metadata?.classId) {
            router.push(`/schedule?notesOpen=${n.metadata.classId}`);
        } else if (n.category === "CHAT" && n.metadata?.conversationId) {
            router.push(`/chat?convId=${n.metadata.conversationId}`);
        } else if (n.category === "CLASS" || n.category === "SCHEDULE" || n.category === "SYSTEM") {
            router.push(
                n.metadata?.classId ? `/schedule?highlight=${n.metadata.classId}` : `/schedule`,
            );
        } else if (n.category === "EXAM") {
            router.push(
                n.metadata?.examId ? `/exercises?highlight=${n.metadata.examId}` : `/exercises`,
            );
        } else if (n.category === "ENROLLMENT") {
            router.push(
                n.metadata?.batchId ? `/batches?highlight=${n.metadata.batchId}` : `/batches`,
            );
        } else if (n.category === "BATCH") {
            router.push(`/batches?tab=change-request`);
        } else if (n.category === "SYSTEM" && n.metadata?.ticketId) {
            router.push(`/support?highlight=${n.metadata.ticketId}`);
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
                <div className="flex items-center justify-between w-full md:w-auto gap-3">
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
                        disabled={unreadCount === 0}
                        onClick={markAllRead}
                        className="!px-2 sm:!px-3"
                    >
                        <IconChecks size={16} className="sm:mr-1.5" />
                        <span className="hidden sm:inline">Mark all as read</span>
                    </Button>
                </div>
            }
        >
            <div className="p-6 max-w-3xl mx-auto w-full">
                {visible.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <ThemeIcon size={56} radius="xl" variant="light" color="gray" className="mb-4">
                            <IconBellOff size={26} />
                        </ThemeIcon>
                        <Text fw={600} className="text-slate-700 dark:text-slate-300">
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
                                    className={`w-full text-left rounded-2xl border p-4 flex items-start gap-4 transition-colors ${
                                        n.read
                                            ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                                            : "bg-sky-50 dark:bg-sky-900/10 border-sky-200 dark:border-sky-800/50"
                                    } hover:border-sky-300 dark:hover:border-sky-700`}
                                >
                                    <ThemeIcon size={40} radius="xl" variant="light" color={meta.color} className="shrink-0">
                                        <Icon size={19} />
                                    </ThemeIcon>
                                    <div className="flex-1 min-w-0">
                                        <Group justify="space-between" gap={8} wrap="nowrap">
                                            <Text fw={700} size="sm" className="text-slate-900 dark:text-white">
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
