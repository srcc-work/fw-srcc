"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Bell1, BellDisabled2, Check, Close2, Copy1, Exit, MenuHamburger1, MoonStar1, Search1, Sun1, User2 } from "@tailgrids/icons";
import { useDismissable } from "@/hooks/useDismissable";
import { useNotifications } from "@/hooks/useNotifications";
import { useLiveState } from "@/lib/live";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { getNotificationRoute } from "@/lib/notificationRouting";
import { rewriteAssetUrl } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { Avatar, AvatarFallback, AvatarImage } from "../tailgrids/core/avatar";
import { CommandMenu } from "./CommandMenu";
import { HOME, NAV, PORTAL_NAME, firstHref, groupForPath, groupItems, isActivePath, type NavGroup, type NavItem } from "./navConfig";

const Logo = require("@public/logo.png");

interface PortalNavProps {
    session?: { user: { id?: string; email?: string; user_metadata?: { full_name?: string; avatar_url?: string } } } | null;
    fullName?: string | null;
    avatarUrl?: string | null;
    unreadChatCount?: number;
    onLogout: () => void;
}

const ICON_BUTTON = "relative flex size-9 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white";
const PANEL = "pop-in absolute right-0 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const Count = ({ n, className = "" }: { n: number; className?: string }) =>
    n > 0 ? <span className={`flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F87B1B] px-1 text-[10px] font-bold text-white ${className}`}>{n > 99 ? "99+" : n}</span> : null;

/** Header for all three portals (identical file in teach, class and admin): grouped menu,
 * page search, live status, theme, notifications, account, and a full menu on phones. */
export function PortalNav({ session, fullName, avatarUrl, unreadChatCount = 0, onLogout }: PortalNavProps) {
    const router = useRouter();
    const pathname = usePathname();
    const active = groupForPath(pathname);
    const user = session?.user;
    const name = fullName || user?.user_metadata?.full_name || user?.email || PORTAL_NAME;
    const photo = avatarUrl ?? user?.user_metadata?.avatar_url;
    const badge = (item: NavItem) => (item.badgeKey === "chat" ? unreadChatCount : 0);

    const { colorScheme, toggleColorScheme } = useColorScheme();
    const { notifications, unreadCount, markRead } = useNotifications();
    const [open, setOpen] = useState<"alerts" | "account" | "menu" | "search" | null>(null);
    const [copied, setCopied] = useState(false);
    const close = () => setOpen(null);
    const alertsRef = useDismissable(() => setOpen((o) => (o === "alerts" ? null : o)));
    const accountRef = useDismissable(() => setOpen((o) => (o === "account" ? null : o)));

    // One shared key, so moving to the next group closes the last panel at once.
    const [group, setGroup] = useState<string | null>(null);
    const leave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const enterGroup = (key: string) => { clearTimeout(leave.current); setGroup(key); };
    const leaveGroup = () => { clearTimeout(leave.current); leave.current = setTimeout(() => setGroup(null), 150); };

    useEffect(() => { setGroup(null); setOpen(null); }, [pathname]);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => (o === "search" ? null : "search")); }
            if (e.key === "Escape") { setGroup(null); setOpen((o) => (o === "menu" ? null : o)); }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    // Keep the current tab in view when the strip scrolls sideways.
    const strip = useRef<HTMLElement>(null);
    useEffect(() => {
        const box = strip.current, tab = box?.querySelector<HTMLElement>('[aria-current="page"]');
        if (box && tab) box.scrollLeft = tab.offsetLeft - box.clientWidth / 2 + tab.offsetWidth / 2;
    }, [pathname]);

    const openAlert = (n: (typeof notifications)[number]) => { markRead(n.id); close(); router.push(getNotificationRoute(n) ?? "/notifications"); };
    const copyId = () => {
        if (!user?.id) return;
        navigator.clipboard.writeText(user.id).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {});
    };

    return (
        <header className="fixed inset-x-0 top-0 z-40">
            <div className="relative z-10 flex h-14 items-center gap-3 border-b-2 border-[#F87B1B] bg-[#11224E] px-3 text-white sm:px-6">
                <button type="button" onClick={() => setOpen(open === "menu" ? null : "menu")} aria-label="Menu" aria-expanded={open === "menu"} className={`${ICON_BUTTON} xl:hidden`}>
                    {open === "menu" ? <Close2 size={18} /> : <MenuHamburger1 size={18} />}
                </button>
                <Link href={HOME} className="flex shrink-0 items-center gap-2">
                    <Image src={Logo} alt="" width={27} height={32} />
                    <span className="text-lg font-black leading-none">SRCC</span>
                    <span className="hidden text-[11px] font-medium text-white/60 sm:inline xl:hidden 2xl:inline">{PORTAL_NAME}</span>
                </Link>

                <nav aria-label="Main" className="ml-4 hidden h-full items-center xl:flex">
                    {NAV.map((g) => (
                        <div key={g.key} className="relative flex h-full items-center" onMouseEnter={() => enterGroup(g.key)} onMouseLeave={leaveGroup}>
                            <Link
                                href={firstHref(g)}
                                onFocus={() => enterGroup(g.key)}
                                className={`relative flex h-full items-center whitespace-nowrap px-2.5 text-sm transition-colors 2xl:px-3 ${g.key === active.key ? "font-semibold text-white" : "font-medium text-white/70 hover:text-white"}`}
                            >
                                {g.label}
                                {g.key === active.key && <span className="absolute inset-x-2.5 bottom-0 h-1 rounded-t bg-[#F87B1B]" />}
                            </Link>
                            {group === g.key && <GroupPanel group={g} pathname={pathname} badge={badge} />}
                        </div>
                    ))}
                </nav>

                <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
                    <LiveDot />
                    <button type="button" onClick={() => setOpen("search")} aria-label="Search pages" title="Search pages (Ctrl or Cmd + K)" className={ICON_BUTTON}><Search1 size={18} /></button>
                    <button type="button" onClick={toggleColorScheme} aria-label={colorScheme === "dark" ? "Use light theme" : "Use dark theme"} className={`${ICON_BUTTON} hidden sm:flex`}>
                        {colorScheme === "dark" ? <Sun1 size={18} /> : <MoonStar1 size={18} />}
                    </button>

                    <div className="relative" ref={alertsRef}>
                        <button type="button" onClick={() => setOpen(open === "alerts" ? null : "alerts")} aria-label={`Notifications, ${unreadCount} unread`} aria-expanded={open === "alerts"} className={ICON_BUTTON}>
                            <Bell1 size={18} />
                            <Count n={unreadCount} className="absolute right-0.5 top-0.5" />
                        </button>
                        {open === "alerts" && (
                            <div className={`${PANEL} w-[400px] max-w-[calc(100vw-1.5rem)] max-sm:fixed max-sm:right-3 max-sm:top-14`}>
                                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
                                    <span className="text-sm font-bold text-[#11224E] dark:text-white">Notifications</span>
                                    {unreadCount > 0 && <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{unreadCount} new</span>}
                                </div>
                                <div className="thin-scrollbar max-h-[380px] overflow-y-auto">
                                    {notifications.length === 0 && (
                                        <div className="px-4 py-10 text-center">
                                            <BellDisabled2 size={28} className="mx-auto mb-2.5 text-slate-400" />
                                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">You&apos;re all caught up</p>
                                        </div>
                                    )}
                                    {notifications.slice(0, 8).map((n) => {
                                        const Icon = notifCategoryMeta(n.category).icon;
                                        return (
                                            <button key={n.id} type="button" onClick={() => openAlert(n)} className="flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-white/5">
                                                <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-white ${n.read ? "bg-slate-400 dark:bg-slate-600" : "bg-[#11224E] dark:bg-[#F87B1B]"}`}><Icon size={16} /></span>
                                                <span className="min-w-0 flex-1">
                                                    <span className={`block truncate text-sm text-slate-900 dark:text-white ${n.read ? "font-medium" : "font-bold"}`}>{n.title}</span>
                                                    <span className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{n.message}</span>
                                                    <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.createdAt)}</span>
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <Link href="/notifications" onClick={close} className="flex items-center justify-center gap-1.5 border-t border-slate-200 py-3 text-xs font-semibold text-[#11224E] hover:bg-slate-50 dark:border-slate-700 dark:text-white dark:hover:bg-white/5">
                                    View all <ArrowRight size={14} />
                                </Link>
                            </div>
                        )}
                    </div>

                    <div className="relative" ref={accountRef}>
                        <button type="button" onClick={() => setOpen(open === "account" ? null : "account")} aria-label="Your account" aria-expanded={open === "account"} className="flex items-center gap-2 rounded-lg py-1 pl-1 transition-colors hover:bg-white/10 xl:pr-2">
                            <Avatar size="sm" className="ring-2 ring-white/20">
                                {photo && <AvatarImage src={rewriteAssetUrl(photo)} alt="" />}
                                <AvatarFallback className="bg-[#F87B1B] text-xs text-white">{name.charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span className="hidden max-w-[110px] truncate text-sm font-medium 2xl:block">{name.split(" ")[0]}</span>
                        </button>
                        {open === "account" && (
                            <div className={`${PANEL} w-[260px] py-1.5`}>
                                <div className="px-4 py-2">
                                    <p className="truncate text-sm font-bold text-[#11224E] dark:text-white">{name}</p>
                                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
                                    <button type="button" onClick={copyId} className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">
                                        ID {shortId(user?.id)} {copied ? <Check size={12} /> : <Copy1 size={12} />}<span className="sr-only">Copy full ID</span>
                                    </button>
                                </div>
                                <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                                <Link href="/profile" onClick={close} className="flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5"><User2 size={16} /> Profile and settings</Link>
                                <button type="button" onClick={toggleColorScheme} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50 sm:hidden dark:hover:bg-white/5">
                                    {colorScheme === "dark" ? <Sun1 size={16} /> : <MoonStar1 size={16} />} {colorScheme === "dark" ? "Light theme" : "Dark theme"}
                                </button>
                                <button type="button" onClick={onLogout} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-slate-50 dark:text-red-400 dark:hover:bg-white/5"><Exit size={16} /> Sign out</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <nav ref={strip} aria-label={active.label} className="no-scrollbar relative flex h-12 items-stretch gap-1 overflow-x-auto border-b border-slate-200 bg-white px-2 sm:px-5 dark:border-slate-800 dark:bg-slate-900">
                {groupItems(active).map((item) => {
                    const on = isActivePath(pathname, item.href);
                    const Icon = item.icon;
                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={on ? "page" : undefined}
                            className={`my-1.5 flex items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13px] transition-colors ${on ? "bg-[#11224E] font-semibold text-white dark:bg-[#F87B1B]" : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white"}`}
                        >
                            <Icon size={16} />{item.label}<Count n={badge(item)} />
                        </Link>
                    );
                })}
            </nav>

            {open === "menu" && (
                <nav aria-label="All pages" className="thin-scrollbar fixed inset-x-0 bottom-0 top-14 overflow-y-auto bg-[#0D1B3E] p-4 pb-10 text-white xl:hidden">
                    {NAV.map((g) => (
                        <div key={g.key} className="mb-5">
                            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-white/60">{g.label}</p>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {groupItems(g).map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <Link key={item.href} href={item.href} onClick={close} aria-current={isActivePath(pathname, item.href) ? "page" : undefined} className="flex min-h-12 items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2 text-sm font-medium aria-[current=page]:bg-[#F87B1B]">
                                            <Icon size={18} className="shrink-0" /><span className="min-w-0 flex-1 leading-tight">{item.label}</span><Count n={badge(item)} />
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>
            )}
            <CommandMenu open={open === "search"} onClose={close} />
        </header>
    );
}

function GroupPanel({ group, pathname, badge }: { group: NavGroup; pathname: string; badge: (item: NavItem) => number }) {
    const columns = group.subgroups ?? [{ label: "", items: group.items ?? [] }];
    return (
        <div className="absolute left-0 top-full z-50 pt-1.5">
            <div className={`pop-in flex gap-2 rounded-2xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${group.subgroups ? "w-[600px]" : "w-[320px]"}`}>
                {columns.map((column) => (
                    <div key={column.label} className="min-w-0 flex-1">
                        {column.label && <p className="px-3 pb-1 pt-2 text-xs font-bold text-slate-500 dark:text-slate-400">{column.label}</p>}
                        {column.items.map((item) => {
                            const on = isActivePath(pathname, item.href);
                            const Icon = item.icon;
                            return (
                                <Link key={item.href} href={item.href} className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-slate-100 dark:hover:bg-white/5">
                                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-white ${on ? "bg-[#F87B1B]" : "bg-[#11224E] dark:bg-slate-700"}`}><Icon size={16} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-center gap-2 text-sm font-semibold">{item.label}<Count n={badge(item)} /></span>
                                        {item.description && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{item.description}</span>}
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}

/** Says whether this screen is receiving changes as they happen. */
function LiveDot() {
    const { connected, updatedAt } = useLiveState();
    const time = updatedAt ? new Date(updatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : null;
    const text = connected ? `Live: changes appear by themselves${time ? `. Last refreshed ${time}` : ""}` : "Reconnecting: refreshing every minute until then";
    return (
        <span title={text} role="status" className="mr-1 hidden items-center gap-1.5 text-xs font-medium text-white/75 sm:flex">
            <span className={`size-2 rounded-full ${connected ? "bg-emerald-400" : "bg-amber-400"}`} />{connected ? "Live" : "Offline"}
            <span className="sr-only">{text}</span>
        </span>
    );
}
