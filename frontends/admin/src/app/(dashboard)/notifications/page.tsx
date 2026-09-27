"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell1, BellDisabled2, DoubleCheckMark } from "@tailgrids/icons";
import { FilterPills } from "@/components/ui/FilterPills";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/hooks/useNotifications";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { getNotificationRoute } from "@/lib/notificationRouting";

const CATEGORY_COLORS: Record<string, string> = {
    orange: "#F87B1B",
    teal: "#059669",
    ocean: "#11224E",
    gray: "#64748B",
};

export default function NotificationsPage() {
    const { notifications, unreadCount, markAllRead, markRead } = useNotifications();
    const router = useRouter();
    const [filter, setFilter] = useState<"all" | "unread">("all");

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        const route = getNotificationRoute(n);
        if (route) router.push(route);
    };

    const visible = useMemo(
        () => (filter === "unread" ? notifications.filter((n) => !n.read) : notifications),
        [notifications, filter],
    );

    return (
        <div className="w-full">
            <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
                <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
                    <FilterPills
                        value={filter}
                        onChange={(v) => setFilter(v as "all" | "unread")}
                        options={[
                            { label: "All", value: "all", count: notifications.length },
                            { label: "Unread", value: "unread", count: unreadCount },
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
                    <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                        {visible.map((n) => {
                            const meta = notifCategoryMeta(n.category);
                            const Icon = meta.icon;
                            const color = CATEGORY_COLORS[meta.color] ?? CATEGORY_COLORS.gray;
                            return (
                                <li key={n.id}>
                                    <button
                                        onClick={() => handleNotificationClick(n)}
                                        className="grid w-full grid-cols-[0.75rem_2rem_1fr_auto] items-start gap-x-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                    >
                                        <span className="mt-2.5 flex justify-center">
                                            {!n.read && <span className="h-2 w-2 rounded-full bg-[#F87B1B]" aria-label="Unread" />}
                                        </span>
                                        <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ backgroundColor: color }}>
                                            <Icon size={16} />
                                        </span>
                                        <span className="min-w-0">
                                            <span className={`block text-sm text-[var(--text-primary)] ${n.read ? "font-medium" : "font-bold"}`}>{n.title}</span>
                                            <span className="mt-0.5 block text-sm text-slate-500">{n.message}</span>
                                        </span>
                                        <span className="pt-0.5 text-xs text-slate-500">{timeAgo(n.createdAt)}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </div>
    );
}
