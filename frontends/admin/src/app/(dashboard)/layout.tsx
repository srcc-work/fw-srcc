"use client";
import React, { useEffect, useState, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    IconLayoutDashboard,
    IconUsersGroup,
    IconSchool,
    IconBooks,
    IconChevronLeft,
    IconChevronRight,
    IconMessageCircle,
    IconUsers,
    IconUserCircle,
    IconListCheck,
    IconVideo,
    IconHistory,
    IconPackage,
    IconCalendarTime,
    IconWallet,
    IconAdjustmentsAlt,
    IconTicket,
    IconBell,
    IconLifebuoy,
    IconServer2,
    IconMailFast,
    IconSpeakerphone,
    IconWorldWww,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import { Tooltip, useMantineColorScheme } from "@mantine/core";
import GlobalNavbar from "@/components/GlobalNavbar";
import { useAdmin, AdminProvider } from "@/modules/admin/AdminContext";
import { supabase, getLoginUrl } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useChat, ChatProvider } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";
import { LoadingScreen } from "@/components/LoadingScreen";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";

function DashboardLayout({ children }: { children: ReactNode }) {
    const { session, user, fullName, loading } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const router = useRouter();
    const currentPath = usePathname();
    const onNavigate = (p: string) => router.push(p);
    const { conversations } = useChat();
    const unreadChatCount = conversations.reduce(
        (acc, c) => acc + c.unreadCount,
        0,
    );
    const { data: ticketCountData } = useSWR(
        session?.access_token ? ["/admin/support-tickets/count", session.access_token] : null,
        ([url, token]: [string, string]) => apiFetch(url, token),
        { refreshInterval: 60000 },
    );
    const openTicketCount = ticketCountData?.open || 0;

    const onLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };
    const [isCollapsed, setIsCollapsed] = useState(() => {
        if (typeof window !== "undefined") {
            return localStorage.getItem("admin-sidebar-collapsed") === "true";
        }
        return false;
    });

    useEffect(() => {
        const saved = localStorage.getItem("admin-sidebar-collapsed");
        if (saved !== null) setIsCollapsed(saved === "true");
    }, []);

    const toggleSidebar = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem("admin-sidebar-collapsed", String(next));
    };

    // The sidebar itself is `hidden lg:flex` (desktop-only) — without this,
    // <main>'s paddingLeft below was always 72/260px regardless of viewport,
    // reserving space for a sidebar that isn't there below lg and squeezing/
    // overflowing every dashboard page's content on tablet/mobile.
    const [isDesktop, setIsDesktop] = useState(false);
    useEffect(() => {
        const mql = window.matchMedia("(min-width: 1024px)");
        setIsDesktop(mql.matches);
        const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
        mql.addEventListener("change", onChange);
        return () => mql.removeEventListener("change", onChange);
    }, []);

    const nav = [
        { href: "/dashboard", icon: IconLayoutDashboard, label: "Dashboard" },
        { href: "/batches", icon: IconUsers, label: "Batches" },
        { href: "/bundles", icon: IconPackage, label: "Bundles" },
        { href: "/schedule", icon: IconCalendarTime, label: "Schedule" },
        { href: "/recordings", icon: IconVideo, label: "Recordings" },
        { href: "/chat", icon: IconMessageCircle, label: "Chat" },
        { href: "/audit-logs", icon: IconHistory, label: "Audit Logs" },
        {
            href: "/students",
            icon: IconUsersGroup,
            label: "Student Management",
        },
        { href: "/teachers", icon: IconSchool, label: "Teacher Management" },
        { href: "/parents", icon: IconUserCircle, label: "Parent Management" },
        { href: "/payments", icon: IconWallet, label: "Payments" },
        { href: "/promo-codes", icon: IconTicket, label: "Promo Codes" },
        { href: "/notifications", icon: IconBell, label: "Notifications" },
        { href: "/support-tickets", icon: IconLifebuoy, label: "Support Tickets" },
        { href: "/platform-status", icon: IconServer2, label: "Platform Status" },
        { href: "/prelaunch-signups", icon: IconMailFast, label: "Prelaunch Signups" },
        { href: "/broadcasts", icon: IconSpeakerphone, label: "Broadcasts" },
        { href: "/site-content", icon: IconWorldWww, label: "Site Content" },
        { href: "/email-settings", icon: IconMailFast, label: "GoTrue Settings" },
        { href: "/settings", icon: IconAdjustmentsAlt, label: "Settings" },
    ];

    if (loading) {
        // LoadingScreen is safe pre-hydration for the same reason the old
        // spinner had to avoid `c` (the colorScheme-branched palette): it never
        // conditionally picks between two different static objects based on
        // client-only state, so server and client render the same markup.
        return <LoadingScreen />;
    }

    return (
        <div className="h-screen bg-[var(--surface)] text-[var(--text-primary)] flex flex-col overflow-hidden font-sans">
            <GlobalNavbar
                session={session || undefined}
                fullName={fullName}
                onLogout={onLogout}
                toggleSidebar={toggleSidebar}
            />

            <div className="flex-1 flex overflow-hidden relative pt-[64px]">
                <motion.aside
                    initial={false}
                    animate={{ width: isCollapsed ? 72 : 260 }}
                    transition={{ duration: 0.2 }}
                    className="absolute inset-y-0 left-0 top-[64px] hidden lg:flex flex-col z-30 bg-[var(--surface-card)] border-r border-[var(--border)]"
                >
                    <div className="absolute -right-4 top-6 z-40">
                        <button
                            onClick={toggleSidebar}
                            className="flex items-center justify-center w-8 h-8 rounded-full border border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors shadow-sm"
                        >
                            {isCollapsed ? (
                                <IconChevronRight size={16} />
                            ) : (
                                <IconChevronLeft size={16} />
                            )}
                        </button>
                    </div>
                    <nav
                        className={`flex-1 pt-6 pb-6 mt-6 space-y-3 overflow-y-auto no-scrollbar ${
                            isCollapsed ? "px-3" : "px-5"
                        }`}
                    >
                        {nav.map((item) => {
                            const Icon = item.icon;
                            const active =
                                currentPath === item.href ||
                                (item.href === "/courses" &&
                                    currentPath.startsWith("/courses/"));
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    title={isCollapsed ? item.label : ""}
                                    className="block"
                                >
                                    <div
                                        className={`flex items-center min-h-[3rem] px-4 rounded-xl transition-all text-sm font-medium cursor-pointer ${
                                            active
                                                ? "bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-400"
                                                : "text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]"
                                        } ${isCollapsed ? "justify-center px-0" : ""}`}
                                    >
                                        <div className="relative flex items-center justify-center">
                                            <Icon
                                                size={24}
                                                className={`shrink-0 ${
                                                    active
                                                        ? "text-sky-600 dark:text-sky-400"
                                                        : "text-[var(--text-muted)]"
                                                }`}
                                            />
                                            {item.href === "/chat" &&
                                                unreadChatCount > 0 && (
                                                    <div
                                                        className={`absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold px-1 min-w-[16px] text-center rounded-full border-2 border-white dark:border-[#0F172A] ${
                                                            isCollapsed
                                                                ? ""
                                                                : "transform scale-90"
                                                        }`}
                                                    >
                                                        {unreadChatCount > 99
                                                            ? "99+"
                                                            : unreadChatCount}
                                                    </div>
                                                )}
                                            {item.href === "/support-tickets" &&
                                                openTicketCount > 0 && (
                                                    <div
                                                        className={`absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold px-1 min-w-[16px] text-center rounded-full border-2 border-white dark:border-[#0F172A] ${
                                                            isCollapsed
                                                                ? ""
                                                                : "transform scale-90"
                                                        }`}
                                                    >
                                                        {openTicketCount > 99
                                                            ? "99+"
                                                            : openTicketCount}
                                                    </div>
                                                )}
                                        </div>
                                        <AnimatePresence>
                                            {!isCollapsed && (
                                                <motion.span
                                                    initial={{
                                                        opacity: 0,
                                                        width: 0,
                                                    }}
                                                    animate={{
                                                        opacity: 1,
                                                        width: "auto",
                                                    }}
                                                    exit={{
                                                        opacity: 0,
                                                        width: 0,
                                                    }}
                                                    className="ml-4 truncate whitespace-nowrap text-[15px]"
                                                >
                                                    {item.label}
                                                </motion.span>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="p-5 border-t border-[var(--border)]">
                        <div
                            className={`flex items-center ${
                                isCollapsed ? "justify-center" : "gap-4"
                            } transition-all duration-300`}
                        >
                            <div className="w-10 h-10 shrink-0 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-400 flex items-center justify-center font-bold text-lg shadow-sm border border-sky-200 dark:border-sky-800/50">
                                {(fullName || user?.user_metadata?.full_name || "A")[0]}
                            </div>
                            <AnimatePresence>
                                {!isCollapsed && (
                                    <motion.div
                                        initial={{ opacity: 0, width: 0 }}
                                        animate={{ opacity: 1, width: "auto" }}
                                        exit={{ opacity: 0, width: 0 }}
                                        className="min-w-0 flex-1 overflow-hidden whitespace-nowrap"
                                    >
                                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                                            {fullName || user?.user_metadata?.full_name ||
                                                "Administrator"}
                                        </p>
                                        <p className="text-xs text-[var(--text-muted)] truncate">
                                            {user?.email}
                                        </p>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </motion.aside>

                <motion.main
                    initial={false}
                    animate={{ paddingLeft: isDesktop ? (isCollapsed ? 72 : 260) : 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex-1 flex flex-col h-full w-full relative min-h-0"
                >
                    <AnimatePresence mode="wait">{children}</AnimatePresence>
                </motion.main>
            </div>
        </div>
    );
}

export default function AdminLayoutWrapper({
    children,
}: {
    children: ReactNode;
}) {
    return (
        <AdminProvider>
            <NotificationProvider>
                <ChatProvider>
                    <DashboardLayout>{children}</DashboardLayout>
                </ChatProvider>
            </NotificationProvider>
        </AdminProvider>
    );
}
