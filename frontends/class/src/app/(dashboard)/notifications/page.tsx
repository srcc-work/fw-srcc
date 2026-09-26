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
import { getNotificationRoute } from "@/lib/notificationRouting";

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function dayLabel(d: Date, now: Date) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (sameDay(d, now)) return "Today";
    if (sameDay(d, yesterday)) return "Yesterday";
    return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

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
        const now = new Date();
        const list = filter === "unread" ? notifications.filter((n) => !n.read) : notifications;
        const map = new Map<string, any[]>();
        for (const n of list) {
            const key = dayLabel(new Date(n.createdAt), now);
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(n);
        }
        return Array.from(map.entries());
    }, [notifications, filter]);

    return (
        <PageShell>
            <SubNavbar
                actions={
                    <div className="flex w-full items-center justify-between gap-3 md:w-auto">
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
            <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
                {groups.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <IconBellOff size={28} className="mb-3 text-slate-400" />
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                            {filter === "unread" ? "No unread notifications" : "You are all caught up"}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                            {filter === "unread"
                                ? "Everything has been read - switch to All to see your history."
                                : "New notifications will show up here."}
                        </p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-8">
                        {groups.map(([label, items]) => (
                            <section key={label}>
                                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</h2>
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                    {items.map((n) => {
                                        const meta = notifCategoryMeta(n.category);
                                        return (
                                            <li key={n.id}>
                                                <button
                                                    type="button"
                                                    onClick={() => handleNotificationClick(n)}
                                                    className="grid w-full grid-cols-[0.75rem_1fr_auto] items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                                >
                                                    <span
                                                        aria-label={n.read ? undefined : "Unread"}
                                                        className={`mt-1.5 h-2 w-2 rounded-full ${n.read ? "bg-transparent" : "bg-[#F87B1B]"}`}
                                                    />
                                                    <span className="min-w-0">
                                                        <span className={`block text-sm text-slate-900 dark:text-white ${n.read ? "font-medium" : "font-bold"}`}>
                                                            {n.title}
                                                        </span>
                                                        <span className="mt-0.5 block text-sm text-slate-500">{n.message}</span>
                                                        {meta.label && (
                                                            <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                                                                {meta.label}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className="shrink-0 text-xs tabular-nums text-slate-400">{timeAgo(n.createdAt)}</span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                    </div>
                )}
            </div>
        </PageShell>
    );
}
