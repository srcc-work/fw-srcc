"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell1, BellDisabled2, DoubleCheckMark } from "@tailgrids/icons";
import { SegmentedControl } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/hooks/useNotifications";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { resolveChartColor } from "@/lib/chartColors";

const CATEGORY_COLORS: Record<string, string> = {
    orange: "#F87B1B",
    teal: "#0ca678",
    ocean: "#11224E",
    gray: "#64748B",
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
            router.push(`/batches`);
        } else if (n.category === "SYSTEM") {
            if (n.type === "AUDIT_LOG") {
                router.push(`/audit-logs`);
            }
        }
    };

    const visible = useMemo(
        () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
        [notifications, filter],
    );

    return (
        <div className="w-full">
            <div className="p-6 max-w-5xl mx-auto w-full">
                <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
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
                        variant="outline"
                        leftSection={<DoubleCheckMark size={14} />}
                        disabled={unreadCount === 0}
                        onClick={markAllRead}
                    >
                        Mark all as read
                    </Button>
                </div>
                {visible.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <div className="w-14 h-14 rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: "#F1F5F9", color: "#64748B" }}>
                            <BellDisabled2 size={26} />
                        </div>
                        <p className="font-semibold text-[var(--text-primary)]">
                            {filter === "unread" ? "No unread notifications" : "You're all caught up"}
                        </p>
                        <p className="text-sm text-slate-500 mt-1">
                            {filter === "unread"
                                ? "Everything has been read - switch to All to see your history."
                                : "New notifications will show up here."}
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-3">
                        {visible.map((n) => {
                            const meta = notifCategoryMeta(n.category);
                            const Icon = meta.icon;
                            const color = CATEGORY_COLORS[meta.color] ?? CATEGORY_COLORS.gray;
                            return (
                                <button
                                    key={n.id}
                                    onClick={() => handleNotificationClick(n)}
                                    className={`w-full text-left rounded-2xl border p-4 flex items-start gap-4 transition-colors hover:border-[#11224E] dark:hover:border-slate-500 ${
                                        n.read ? "opacity-80" : ""
                                    }`}
                                    style={{
                                        backgroundColor: n.read ? "var(--surface-card)" : `${resolveChartColor("ocean.6")}1A`,
                                        borderColor: "var(--border)",
                                    }}
                                >
                                    <div
                                        className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center"
                                        style={{ backgroundColor: color, color: "#FFFFFF" }}
                                    >
                                        <Icon size={19} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-bold text-sm text-[var(--text-primary)]">
                                                {n.title}
                                            </span>
                                            <span className="text-xs text-slate-500 shrink-0">
                                                {timeAgo(n.createdAt)}
                                            </span>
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
        </div>
    );
}
