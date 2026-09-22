"use client";

import React, { useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { shortId } from "@/lib/shortId";
import {
    Sun1,
    MoonStar1,
    Exit,
    User2,
    MenuHamburger1,
    Close2,
    Bell1,
    BellDisabled2,
    ArrowRight,
} from "@tailgrids/icons";
import Image from "next/image";
import { rewriteAssetUrl } from "@/lib/portal";
import { useNotifications } from "@/hooks/useNotifications";
import { useDismissable } from "@/hooks/useDismissable";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { getNotificationRoute } from "@/lib/notificationRouting";
import { useChat } from "@/hooks/useChat";
import { CLASS_NAV, groupItems, groupForPath } from "./nav/navConfig";
import { NavGroupMenu } from "./nav/NavGroupMenu";
import { Avatar, AvatarFallback, AvatarImage } from "./tailgrids/core/avatar";

const Logo = require("@public/logo.png");

type PortalSession = {
    access_token: string;
    user: {
        id?: string;
        email?: string;
        user_metadata?: {
            full_name?: string;
            avatar_url?: string;
            role?: string;
        };
    };
};

interface GlobalNavbarProps {
    session?: PortalSession;
    avatarUrl?: string | null;
    onLogout: () => void;
}

export default function GlobalNavbar({ session, avatarUrl, onLogout }: GlobalNavbarProps) {
    const { colorScheme, toggleColorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const pathname = usePathname();
    const router = useRouter();
    const { conversations } = useChat();
    const unreadChatCount = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

    const displayName = session?.user?.user_metadata?.full_name ?? session?.user?.email ?? "Account";
    const firstName = displayName.split(" ")[0];
    const initials = displayName.charAt(0).toUpperCase();

    const { notifications, unreadCount, markRead } = useNotifications();

    const [notifOpen, setNotifOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);

    const [openGroupKey, setOpenGroupKey] = useState<string | null>(null);
    const groupCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const openGroup = (key: string) => {
        if (groupCloseTimer.current) { clearTimeout(groupCloseTimer.current); groupCloseTimer.current = null; }
        setOpenGroupKey(key);
    };
    const closeGroupSoon = () => {
        if (groupCloseTimer.current) clearTimeout(groupCloseTimer.current);
        groupCloseTimer.current = setTimeout(() => setOpenGroupKey(null), 150);
    };
    const notifRef = useDismissable<HTMLDivElement>(() => setNotifOpen(false));
    const menuRef = useDismissable<HTMLDivElement>(() => setMenuOpen(false));

    const activeGroup = groupForPath(pathname);
    const badgeFor = (key?: "chat") => (key === "chat" ? unreadChatCount : 0);

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        setNotifOpen(false);
        const route = getNotificationRoute(n);
        if (route) router.push(route);
    };

    return (
        <header className="fixed top-0 left-0 right-0 z-40">
            <div className="flex items-center gap-2 h-14 px-4 sm:px-6 bg-[#11224E] border-b-2 border-[#F87B1B]">
                <button
                    onClick={() => setMobileOpen((o) => !o)}
                    aria-label="Toggle menu"
                    className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:bg-white/10 transition-colors shrink-0"
                >
                    {mobileOpen ? <Close2 size={18} /> : <MenuHamburger1 size={18} />}
                </button>

                <button
                    onClick={() => router.push("/")}
                    className="flex items-center gap-2 cursor-pointer bg-transparent border-0 shrink-0"
                >
                    <Image src={Logo} alt="Logo" width={26} height={26} />
                    <span className="hidden sm:inline-flex items-baseline font-extrabold text-[18px] text-white">
                        SRCC
                        <span className="text-[11px] font-medium text-white/50 ml-2">Learn</span>
                    </span>
                </button>

                <nav className="hidden lg:flex items-center gap-1 ml-6">
                    {CLASS_NAV.map((group) => (
                        <NavGroupMenu
                            key={group.key}
                            group={group}
                            active={group.key === activeGroup.key}
                            activePath={pathname}
                            badgeFor={badgeFor}
                            onNavigate={(href) => router.push(href)}
                            isOpen={openGroupKey === group.key}
                            onOpen={() => openGroup(group.key)}
                            onClose={closeGroupSoon}
                        />
                    ))}
                </nav>

                <div className="flex items-center gap-1.5 ml-auto shrink-0">
                    <button
                        onClick={() => toggleColorScheme()}
                        aria-label="Toggle theme"
                        title={isDark ? "Light mode" : "Dark mode"}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white/70 hover:bg-white/10 transition-colors"
                    >
                        {isDark ? <Sun1 size={18} /> : <MoonStar1 size={18} />}
                    </button>

                    <div className="relative" ref={notifRef}>
                        <button
                            onClick={() => setNotifOpen((o) => !o)}
                            aria-label="Notifications"
                            className="relative w-9 h-9 rounded-lg flex items-center justify-center text-white/70 hover:bg-white/10 transition-colors"
                        >
                            <Bell1 size={18} />
                            {unreadCount > 0 && (
                                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F87B1B] text-white text-[10px] font-bold flex items-center justify-center">
                                    {unreadCount > 99 ? "99+" : unreadCount}
                                </span>
                            )}
                        </button>

                        {notifOpen && (
                            <div className="absolute right-0 mt-2 w-[400px] max-w-[90vw] rounded-2xl shadow-lg border overflow-hidden bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-bold text-[#11224E] dark:text-white">
                                            Notifications
                                        </span>
                                        {unreadCount > 0 && (
                                            <span className="text-xs font-semibold text-[#F87B1B]">
                                                {unreadCount} new
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="max-h-[380px] overflow-y-auto">
                                    {notifications.length === 0 ? (
                                        <div className="py-10 px-4 text-center">
                                            <BellDisabled2 size={28} className="mx-auto mb-2.5 opacity-40 text-slate-400" />
                                            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                                                You&apos;re all caught up
                                            </p>
                                            <p className="text-xs mt-0.5 text-slate-400 dark:text-slate-500">
                                                No notifications yet
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col">
                                            {notifications.slice(0, 8).map((n) => {
                                                const meta = notifCategoryMeta(n.category);
                                                const Icon = meta.icon;
                                                return (
                                                    <button
                                                        key={n.id}
                                                        onClick={() => handleNotificationClick(n)}
                                                        className={`flex gap-3 items-start px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03] ${
                                                            n.read ? "" : "bg-[#11224E]/[0.03] dark:bg-[#F87B1B]/[0.06]"
                                                        }`}
                                                    >
                                                        <span className="shrink-0 w-[34px] h-[34px] rounded-full flex items-center justify-center bg-[#11224E] text-white">
                                                            <Icon size={16} />
                                                        </span>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-sm font-semibold truncate text-[#11224E] dark:text-white">
                                                                    {n.title}
                                                                </span>
                                                                {!n.read && (
                                                                    <span className="w-2 h-2 rounded-full shrink-0 mt-1 bg-[#F87B1B]" />
                                                                )}
                                                            </div>
                                                            <p className="text-xs mt-0.5 line-clamp-2 text-slate-500 dark:text-slate-400">
                                                                {n.message}
                                                            </p>
                                                            <p className="text-[10px] mt-1 text-slate-400 dark:text-slate-500">
                                                                {timeAgo(n.createdAt)}
                                                            </p>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                                <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-center">
                                    <button
                                        onClick={() => {
                                            setNotifOpen(false);
                                            router.push("/notifications");
                                        }}
                                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#11224E] hover:bg-[#0d1a3d] transition-colors"
                                    >
                                        View all notifications <ArrowRight size={14} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="relative" ref={menuRef}>
                        <button
                            onClick={() => setMenuOpen((o) => !o)}
                            className="flex items-center gap-2 cursor-pointer pl-1 pr-2 py-1 rounded-lg hover:bg-white/10 transition-colors"
                        >
                            <Avatar size="sm" className="ring-2 ring-white/15">
                                {avatarUrl && <AvatarImage src={rewriteAssetUrl(avatarUrl)} alt={displayName} />}
                                <AvatarFallback className="bg-[#F87B1B] text-xs">{initials}</AvatarFallback>
                            </Avatar>
                            <span className="hidden sm:flex flex-col items-start leading-tight">
                                <span className="text-sm font-medium max-w-[140px] truncate text-white">{firstName}</span>
                                <span className="text-[10px] font-mono text-white/40">{shortId(session?.user?.id)}</span>
                            </span>
                        </button>

                        {menuOpen && (
                            <div className="absolute right-0 mt-2 w-[220px] rounded-xl shadow-lg border overflow-hidden py-1 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                                <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                                    <User2 size={14} className="shrink-0" />
                                    <span className="truncate">{session?.user?.email}</span>
                                </div>
                                <button
                                    onClick={() => {
                                        setMenuOpen(false);
                                        router.push("/profile");
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                                >
                                    <User2 size={14} /> Profile & Settings
                                </button>
                                <div className="border-t my-1 border-slate-200 dark:border-slate-800" />
                                <button
                                    onClick={onLogout}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors"
                                >
                                    <Exit size={14} /> Sign out
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Contextual sub-tab strip - appears once inside a domain group,
                matching admin/teach's shell. Shown at every breakpoint (mobile
                gets horizontal scroll) - the hamburger below still covers
                cross-group switching on small screens. */}
            <div className="h-12 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center px-4 sm:px-6 overflow-x-auto no-scrollbar">
                <nav className="flex items-center gap-6 text-xs font-medium whitespace-nowrap">
                    {groupItems(activeGroup).map((item) => {
                        const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
                        const Icon = item.icon;
                        const badge = badgeFor(item.badgeKey);
                        return (
                            <button
                                key={item.href}
                                onClick={() => router.push(item.href)}
                                className={`flex items-center gap-1.5 pb-3.5 pt-4 border-b-2 transition-colors ${
                                    active
                                        ? "border-[#11224E] dark:border-[#F87B1B] text-[#11224E] dark:text-white font-bold"
                                        : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-700"
                                }`}
                            >
                                <Icon size={16} className={active ? "text-[#F87B1B]" : ""} />
                                {item.label}
                                {badge > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-600 text-white font-bold">
                                        {badge > 99 ? "99+" : badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>
            </div>

            {mobileOpen && (
                <div className="lg:hidden border-t border-white/10 bg-[#0d1a3d] px-3 py-2 flex flex-col gap-0.5 max-h-[70vh] overflow-y-auto">
                    {CLASS_NAV.map((group) => (
                        <div key={group.key} className="mb-1">
                            <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-white/40">{group.label}</p>
                            {groupItems(group).map((item) => {
                                const Icon = item.icon;
                                const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
                                const badge = badgeFor(item.badgeKey);
                                return (
                                    <button
                                        key={item.href}
                                        onClick={() => {
                                            setMobileOpen(false);
                                            router.push(item.href);
                                        }}
                                        className={`w-full flex items-center gap-3 px-3 h-11 rounded-lg text-sm font-medium transition-colors ${
                                            active ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5"
                                        }`}
                                    >
                                        <Icon size={18} />
                                        {item.label}
                                        {badge > 0 && (
                                            <span className="ml-auto min-w-[16px] h-4 px-1 rounded-full bg-[#F87B1B] text-white text-[10px] font-bold flex items-center justify-center">
                                                {badge > 99 ? "99+" : badge}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
            )}
        </header>
    );
}
