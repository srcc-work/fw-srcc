"use client";
// Identical in teach, class and admin: change all three.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BellDisabled2, DoubleCheckMark } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { LIST, ListCard } from "@/components/ui/ListCard";
import { useNotifications } from "@/hooks/useNotifications";
import { usePagedList } from "@/hooks/usePortalApi";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { getNotificationRoute } from "@/lib/notificationRouting";
import { Page, Tabs } from "./Page";

const parse = (m: unknown) => { try { return typeof m === "string" ? JSON.parse(m) : m ?? undefined; } catch { return undefined; } };

/** Every notification this person has had, page by page. The bell shows only the newest. */
export function NotificationHistory() {
    const [show, setShow] = useState("");
    const list = usePagedList<{ notifications: any[] }>("/notifications", { history: "1", unread: show || null }, 20);
    const { markRead, markAllRead, unreadCount } = useNotifications();
    const router = useRouter();
    const rows = (list.data?.notifications ?? []).map((n) => ({ ...n, metadata: parse(n.metadata) }));
    const open = async (n: any) => {
        const href = getNotificationRoute(n);
        if (!n.read) { await markRead(n.id); list.mutate(); }
        if (href) router.push(href);
    };
    return (
        <Page>
            <ListCard list={list} filtered={!!show}
                filters={<>
                    <Tabs label="Show" value={show} onChange={setShow} items={[{ value: "", label: "All" }, { value: "1", label: "Unread" }]} />
                    <Button size="sm" variant="outline" className="sm:ml-auto" leftSection={<DoubleCheckMark size={14} />} disabled={unreadCount === 0 && !rows.some((n) => !n.read)} onClick={async () => { await markAllRead(); list.mutate(); }}>Mark all as read</Button>
                </>}
                empty={<EmptyState icon={<BellDisabled2 />} pose="sleep" title="You are all caught up" description="New notifications appear here." />}>
                <ul className={LIST}>
                    {rows.map((n) => {
                        const meta = notifCategoryMeta(n.category), Icon = meta.icon;
                        return (
                            <li key={n.id}>
                                <button type="button" onClick={() => open(n)} className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:px-5">
                                    <span className="relative flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#11224E] text-white dark:bg-slate-700"><Icon size={16} />{!n.read && <span aria-label="Unread" className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-white bg-[#F87B1B] dark:border-slate-900" />}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className={`block break-words text-sm text-slate-900 dark:text-white ${n.read ? "font-medium" : "font-bold"}`}>{n.title}</span>
                                        <span className="mt-0.5 block break-words text-sm text-slate-500 dark:text-slate-400">{n.message}</span>
                                    </span>
                                    <span className="shrink-0 pt-0.5 text-xs text-slate-500 dark:text-slate-400">{timeAgo(n.createdAt)}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </ListCard>
        </Page>
    );
}
