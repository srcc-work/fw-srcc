"use client";

import React, { useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
import { Poppins } from "next/font/google";
import {
    Bell1,
    BellDisabled2,
    User2,
    Copy1,
    Check,
    Exit,
    ArrowRight,
} from "@/lib/navIcons";
import { shortId } from "@/lib/shortId";
import { rewriteAssetUrl } from "@/lib/portal";
import { useNotifications } from "@/hooks/useNotifications";
import { useDismissable } from "@/hooks/useDismissable";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";
import { ADMIN_NAV, groupForPath, groupItems } from "./navConfig";
import { NavGroupMenu } from "./NavGroupMenu";
import { Avatar, AvatarFallback, AvatarImage } from "../tailgrids/core/avatar";

const Logo = require("@public/logo.png");
const poppins = Poppins({ weight: ["700", "800"], subsets: ["latin"], display: "swap" });

type PortalSession = {
    access_token: string;
    user: { id?: string; email?: string; user_metadata?: { full_name?: string; avatar_url?: string } };
};

// Maps each real admin-facing notification `type` to where it actually lives
// in the app - keep in sync with the `createNotification`/`notifyAdmins`
// call sites in services/scheduling-service and services/auth-service.
const ENROLLMENT_ROUTE_BY_TYPE: Record<string, (n: any) => string> = {
    REGISTRATION_PENDING: (n) => `/enrollment?tab=registrations${n.metadata?.registrationId ? `&highlight=${n.metadata.registrationId}` : ""}`,
    COUNSELLING_BOOKED: (n) => `/enrollment?tab=counselling${n.metadata?.bookingId ? `&highlight=${n.metadata.bookingId}` : ""}`,
};

export default function AdminTopNav({
    session,
    fullName,
    onLogout,
    unreadChatCount = 0,
}: {
    session?: PortalSession;
    fullName?: string;
    onLogout: () => void;
    unreadChatCount?: number;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const activeGroup = groupForPath(pathname);

    const displayName = fullName ?? session?.user?.user_metadata?.full_name ?? session?.user?.email ?? "Admin";
    const firstName = displayName.split(" ")[0];
    const initials = displayName.charAt(0).toUpperCase();
    const avatarUrl = session?.user?.user_metadata?.avatar_url;

    const { notifications, unreadCount, markRead } = useNotifications();
    const [notifOpen, setNotifOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const notifRef = useDismissable(() => setNotifOpen(false));
    const menuRef = useDismissable(() => setMenuOpen(false));

    // Single shared open-group key so hovering a new group closes any other
    // group's panel immediately instead of each running its own close timer
    // (that let adjacent panels overlap while the old one's timer ran out).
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

    const badgeFor = (key?: "chat") =>
        key === "chat" ? unreadChatCount : 0;

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        setNotifOpen(false);
        if (n.category === "CHAT" && n.metadata?.conversationId) {
            router.push(`/chat?convId=${n.metadata.conversationId}`);
        } else if (n.category === "EXAM") {
            router.push(`/exercises`);
        } else if (n.category === "ENROLLMENT") {
            const route = ENROLLMENT_ROUTE_BY_TYPE[n.type];
            router.push(route ? route(n) : `/enrollment`);
        } else if (n.category === "BATCH") {
            router.push(
                n.metadata?.requestId
                    ? `/batches?highlight=${n.metadata.requestId}&tab=change-requests`
                    : `/batches?tab=change-requests`,
            );
        } else if (n.category === "SYSTEM") {
            if (n.type === "NEW_TEACHER_APPLICATION" && n.metadata?.applicationId) {
                router.push(`/career-applications?highlight=${n.metadata.applicationId}`);
            } else if (n.type === "TEACHER_PAYMENT_REQUESTED" && n.metadata?.teacherPaymentId) {
                router.push(`/payroll?highlight=${n.metadata.teacherPaymentId}`);
            } else if (n.type === "AUDIT_LOG") {
                router.push(`/audit-logs`);
            }
        } else if (n.category === "BROADCAST" && n.metadata?.url) {
            router.push(n.metadata.url);
        }
    };

    const copyUid = () => {
        if (!session?.user?.id) return;
        navigator.clipboard.writeText(session.user.id).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <header className="fixed top-0 left-0 right-0 z-40">
            {/* Group bar - dark navy, brand primary, not Stitch's generic neutral-900 */}
            <div className="h-14 bg-[#11224E] text-white flex items-center justify-between px-6 border-b-2 border-[#F87B1B]">
                <div className="flex items-center gap-8 min-w-0">
                    <button onClick={() => router.push("/dashboard")} className="flex items-center gap-2 shrink-0 bg-transparent border-0 cursor-pointer">
                        <Image src={Logo} alt="Logo" width={32} height={32} className="shrink-0" />
                        <span className={`${poppins.className} text-lg font-extrabold leading-none`}>SRCC</span>
                    </button>
                    <nav className="hidden lg:flex items-center gap-1 text-sm">
                        {ADMIN_NAV.map((group) => (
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
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <div className="relative" ref={notifRef}>
                        <button
                            onClick={() => setNotifOpen((o) => !o)}
                            aria-label="Notifications"
                            className="relative w-9 h-9 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors"
                        >
                            <Bell1 size={18} />
                            {unreadCount > 0 && (
                                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F87B1B] text-white text-[10px] font-bold flex items-center justify-center">
                                    {unreadCount > 99 ? "99+" : unreadCount}
                                </span>
                            )}
                        </button>
                        {notifOpen && (
                            <div className="absolute right-0 mt-2 w-[400px] max-w-[90vw] rounded-xl shadow-lg border border-slate-200 bg-white overflow-hidden text-slate-800">
                                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                                    <span className="text-sm font-bold text-[#11224E]">Notifications</span>
                                    {unreadCount > 0 && <span className="text-xs font-semibold text-[#F87B1B]">{unreadCount} new</span>}
                                </div>
                                <div className="max-h-[380px] overflow-y-auto">
                                    {notifications.length === 0 ? (
                                        <div className="py-10 px-4 text-center">
                                            <BellDisabled2 size={28} className="mx-auto mb-2.5 opacity-40 text-slate-400" />
                                            <p className="text-sm font-medium text-slate-500">You&apos;re all caught up</p>
                                        </div>
                                    ) : (
                                        notifications.slice(0, 8).map((n) => {
                                            const meta = notifCategoryMeta(n.category);
                                            const Icon = meta.icon;
                                            return (
                                                <button
                                                    key={n.id}
                                                    onClick={() => handleNotificationClick(n)}
                                                    className={`w-full flex gap-3 items-start px-4 py-3 border-b border-slate-100 text-left hover:bg-slate-50 transition-colors ${
                                                        n.read ? "" : "bg-[#11224E]/[0.03]"
                                                    }`}
                                                >
                                                    <span className="shrink-0 w-[34px] h-[34px] rounded-full flex items-center justify-center bg-[#11224E] text-white">
                                                        <Icon size={16} />
                                                    </span>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-sm font-semibold truncate text-slate-900">{n.title}</span>
                                                            {!n.read && <span className="w-2 h-2 rounded-full shrink-0 mt-1 bg-[#F87B1B]" />}
                                                        </div>
                                                        <p className="text-xs mt-0.5 line-clamp-2 text-slate-500">{n.message}</p>
                                                        <p className="text-[10px] mt-1 text-slate-400">{timeAgo(n.createdAt)}</p>
                                                    </div>
                                                </button>
                                            );
                                        })
                                    )}
                                </div>
                                <div className="p-2.5 border-t border-slate-100 flex justify-center">
                                    <button
                                        onClick={() => { setNotifOpen(false); router.push("/notifications"); }}
                                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold text-[#11224E] bg-slate-100 hover:bg-slate-200 transition-colors"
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
                            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-white/10 transition-colors"
                        >
                            <Avatar size="sm" className="ring-2 ring-white/15">
                                {avatarUrl && <AvatarImage src={rewriteAssetUrl(avatarUrl)} alt={displayName} />}
                                <AvatarFallback className="bg-[#F87B1B] text-xs">{initials}</AvatarFallback>
                            </Avatar>
                            <span className="hidden md:flex flex-col items-start leading-tight">
                                <span className="text-sm font-medium max-w-[120px] truncate text-white">{firstName}</span>
                                <span className="text-[10px] font-mono text-white/40">{shortId(session?.user?.id)}</span>
                            </span>
                        </button>
                        {menuOpen && (
                            <div className="absolute right-0 mt-2 w-[220px] rounded-xl shadow-lg border border-slate-200 bg-white overflow-hidden py-1 text-slate-800">
                                <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500">
                                    <User2 size={14} className="shrink-0" />
                                    <span className="truncate">{session?.user?.email}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-slate-500">
                                    <span>SRCC UID: {shortId(session?.user?.id)}</span>
                                    <button onClick={copyUid} className="shrink-0 p-1 rounded hover:bg-slate-100" title={copied ? "Copied" : "Copy full UID"}>
                                        {copied ? <Check size={12} className="text-emerald-600" /> : <Copy1 size={12} />}
                                    </button>
                                </div>
                                <div className="border-t border-slate-100 my-1" />
                                <button
                                    onClick={() => {
                                        setMenuOpen(false);
                                        router.push("/profile");
                                    }}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                                >
                                    <User2 size={14} /> Profile & Settings
                                </button>
                                <div className="border-t border-slate-100 my-1" />
                                <button onClick={onLogout} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 transition-colors">
                                    <Exit size={14} /> Sign out
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Contextual sub-tab strip - appears once inside a domain group */}
            <div className="h-12 bg-white border-b border-slate-200 flex items-center px-6 overflow-x-auto no-scrollbar">
                <nav className="flex items-center gap-6 text-xs font-medium whitespace-nowrap">
                    {groupItems(activeGroup).map((item) => {
                        const active = pathname === item.href || pathname.startsWith(item.href + "/");
                        const Icon = item.icon;
                        const badge = badgeFor(item.badgeKey);
                        return (
                            <button
                                key={item.href}
                                onClick={() => router.push(item.href)}
                                className={`flex items-center gap-1.5 pb-3.5 pt-4 border-b-2 transition-colors ${
                                    active ? "border-[#11224E] text-[#11224E] font-bold" : "border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300"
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
        </header>
    );
}
