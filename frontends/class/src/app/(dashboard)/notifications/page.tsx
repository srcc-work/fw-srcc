"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/FormFields";
import { BellDisabled2 as IconBellOff, DoubleCheckMark as IconChecks } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { useNotifications } from "@/hooks/useNotifications";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";

const COLOR_HEX: Record<string, string> = {
    ocean: "#11224E", cyan: "#0EA5E9", teal: "#0ca678", grape: "#9C36B5", orange: "#F87B1B", gray: "#64748B",
};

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
        } else if (n.category === "CLASS" || n.category === "SCHEDULE") {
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
        } else if (n.category === "SYSTEM" && n.metadata?.doubtId) {
            router.push(`/doubts?highlight=${n.metadata.doubtId}`);
        } else if (n.category === "SYSTEM") {
            router.push(`/schedule`);
        }
    };

    const visible = useMemo(
        () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
        [notifications, filter],
    );

    return (
        <PageShell>
            <SubNavbar
                actions={
                    <div className="flex items-center justify-between w-full md:w-auto gap-3">
                        <SegmentedControl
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
                            leftSection={<IconChecks size={14} />}
                            disabled={unreadCount === 0}
                            onClick={markAllRead}
                            className="!px-2 sm:!px-3"
                        >
                            <span className="hidden sm:inline">Mark all as read</span>
                        </Button>
                    </div>
                }
            />
            <div className="p-6 w-full">
                {visible.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <div className="w-14 h-14 rounded-full flex items-center justify-center mb-4 bg-slate-100 dark:bg-slate-800 text-slate-500">
                            <IconBellOff size={26} />
                        </div>
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                            {filter === "unread" ? "No unread notifications" : "You're all caught up"}
                        </p>
                        <p className="text-sm text-slate-500 mt-1">
                            {filter === "unread"
                                ? "Everything has been read - switch to All to see your history."
                                : "New notifications will show up here."}
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                        {visible.map((n) => {
                            const meta = notifCategoryMeta(n.category);
                            const Icon = meta.icon;
                            const hex = COLOR_HEX[meta.color] || "#64748B";
                            return (
                                <button
                                    key={n.id}
                                    onClick={() => handleNotificationClick(n)}
                                    className={`w-full text-left rounded-2xl border p-4 flex items-start gap-4 transition-colors ${
                                        n.read
                                            ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                                            : "bg-[#11224E]/[0.03] dark:bg-[#F87B1B]/[0.06] border-[#11224E]/20 dark:border-[#F87B1B]/30"
                                    } hover:border-[#11224E]/40 dark:hover:border-[#F87B1B]/50`}
                                >
                                    <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white" style={{ backgroundColor: hex }}>
                                        <Icon size={19} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2 flex-nowrap">
                                            <p className="font-bold text-sm text-slate-900 dark:text-white">
                                                {n.title}
                                            </p>
                                            <p className="text-xs text-slate-500 shrink-0">
                                                {timeAgo(n.createdAt)}
                                            </p>
                                        </div>
                                        <p className="text-sm text-slate-500 mt-1">
                                            {n.message}
                                        </p>
                                    </div>
                                    {!n.read && (
                                        <div className="w-2.5 h-2.5 rounded-full bg-[#F87B1B] shrink-0 mt-1.5" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </PageShell>
    );
}
