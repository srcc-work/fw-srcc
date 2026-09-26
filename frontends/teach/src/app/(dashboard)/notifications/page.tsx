"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/FormFields";
import { Bell1, BellDisabled2, DoubleCheckMark } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { useNotifications } from "@/hooks/useNotifications";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { getNotificationRoute } from "@/lib/notificationRouting";

const COLOR_HEX: Record<string, string> = {
    ocean: "#11224E", cyan: "#F87B1B", teal: "#059669", grape: "#11224E", orange: "#F87B1B", gray: "#64748B",
};

function dayBucket(iso: string): string {
    const d = new Date(iso);
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((start.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
    if (diffDays <= 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return "This week";
    return "Earlier";
}

const BUCKET_ORDER = ["Today", "Yesterday", "This week", "Earlier"];

export default function NotificationsPage() {
    const { notifications, unreadCount, markAllRead, markRead } = useNotifications();
    const router = useRouter();
    const [filter, setFilter] = useState<"all" | "unread">("all");

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        const route = getNotificationRoute(n);
        if (route) router.push(route);
    };

    const groups = useMemo(() => {
        const list = filter === "unread" ? notifications.filter((n) => !n.read) : notifications;
        const map = new Map<string, any[]>();
        for (const n of list) {
            const key = dayBucket(n.createdAt);
            map.set(key, [...(map.get(key) ?? []), n]);
        }
        return BUCKET_ORDER.filter((k) => map.has(k)).map((k) => ({ label: k, items: map.get(k)! }));
    }, [notifications, filter]);

    return (
        <PageShell title="Notifications" icon={<Bell1 size={20} />}>
            <div className="p-4 sm:p-6 max-w-[820px] mx-auto w-full">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <SegmentedControl
                        value={filter}
                        onChange={(v) => setFilter(v as "all" | "unread")}
                        data={[
                            { label: "All", value: "all" },
                            { label: `Unread${unreadCount > 0 ? ` (${unreadCount})` : ""}`, value: "unread" },
                        ]}
                    />
                    <Button size="xs" variant="light" leftSection={<DoubleCheckMark size={14} />} disabled={unreadCount === 0} onClick={markAllRead}>
                        Mark all as read
                    </Button>
                </div>

                {groups.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <div className="w-14 h-14 rounded-full flex items-center justify-center mb-4 bg-slate-100 dark:bg-slate-800 text-slate-500">
                            <BellDisabled2 size={26} />
                        </div>
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                            {filter === "unread" ? "No unread notifications" : "You're all caught up"}
                        </p>
                        <p className="text-sm text-slate-500 mt-1">
                            {filter === "unread" ? "Everything has been read - switch to All to see your history." : "New notifications will show up here."}
                        </p>
                    </div>
                ) : (
                    groups.map((g) => (
                        <section key={g.label} className="pt-6">
                            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pb-2">{g.label}</h2>
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                                {g.items.map((n) => {
                                    const meta = notifCategoryMeta(n.category);
                                    const Icon = meta.icon;
                                    const hex = COLOR_HEX[meta.color] || "#64748B";
                                    return (
                                        <li key={n.id}>
                                            <button
                                                type="button"
                                                onClick={() => handleNotificationClick(n)}
                                                className="w-full text-left flex items-start gap-3.5 py-3.5 px-1 sm:px-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                            >
                                                <span className="mt-0.5 h-8 w-8 rounded-lg flex items-center justify-center shrink-0 text-white" style={{ backgroundColor: hex }}>
                                                    <Icon size={16} />
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="flex items-baseline justify-between gap-3">
                                                        <span className={`text-sm text-slate-900 dark:text-white ${n.read ? "font-medium" : "font-bold"}`}>{n.title}</span>
                                                        <span className="shrink-0 text-xs text-slate-500">{timeAgo(n.createdAt)}</span>
                                                    </span>
                                                    <span className="mt-0.5 block text-sm text-slate-500">{n.message}</span>
                                                </span>
                                                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-[#F87B1B]"}`} aria-label={n.read ? undefined : "Unread"} />
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))
                )}
            </div>
        </PageShell>
    );
}
