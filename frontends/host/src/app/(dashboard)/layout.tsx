"use client";
import { useEffect, useState, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    IconLayoutDashboard,
    IconChevronLeft,
    IconChevronRight,
    IconBooks,
    IconCalendarTime,
    IconUsersGroup,
    IconClipboardList,
    IconWallet,
    IconMessageCircle,
    IconCalendarCheck,
    IconSettings,
    IconVideo,
    IconSchool,
    IconBell,
    IconLifebuoy,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import GlobalNavbar from "@/components/GlobalNavbar";
import { useTeacher, TeacherProvider } from "@/modules/teacher/TeacherContext";
import { supabase, getLoginUrl } from "@/lib/portal";
import { useChat, ChatProvider } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";

function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { session, user, avatarUrl, fullName } = useTeacher();
    const router = useRouter();
    const currentPath = usePathname();
    const { conversations } = useChat();
    const unreadChatCount = conversations.reduce(
        (acc, c) => acc + c.unreadCount,
        0,
    );

    const onLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };
    const [isCollapsed, setIsCollapsed] = useState(() => {
        if (typeof window !== "undefined") {
            return localStorage.getItem("sidebar-collapsed") === "true";
        }
        return false;
    });

    useEffect(() => {
        const saved = localStorage.getItem("sidebar-collapsed");
        if (saved !== null) setIsCollapsed(saved === "true");
    }, []);

    const toggleSidebar = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem("sidebar-collapsed", String(next));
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
        { href: "/", icon: IconLayoutDashboard, label: "Overview" },
        { href: "/schedule", icon: IconCalendarTime, label: "Schedule" },
        { href: "/students", icon: IconSchool, label: "My Students" },
        { href: "/batches", icon: IconUsersGroup, label: "My Batches" },
        { href: "/recordings", icon: IconVideo, label: "Recordings" },
        { href: "/exercises", icon: IconClipboardList, label: "Exercises" },
        { href: "/earnings", icon: IconWallet, label: "Earnings" },
        { href: "/chat", icon: IconMessageCircle, label: "Chat" },
        { href: "/notifications", icon: IconBell, label: "Notifications" },
        { href: "/support", icon: IconLifebuoy, label: "Support" },
        { href: "/profile", icon: IconSettings, label: "Settings" },
    ];

    return (
        <div className="h-[100dvh] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans">
            <GlobalNavbar
                session={session}
                avatarUrl={avatarUrl}
                fullName={fullName}
                onLogout={onLogout}
                toggleSidebar={toggleSidebar}
            />

            <div className="flex-1 flex overflow-hidden relative">
                <motion.aside
                    initial={false}
                    animate={{ width: isCollapsed ? 72 : 260 }}
                    transition={{ duration: 0.2 }}
                    className="absolute inset-y-0 left-0 hidden lg:flex flex-col z-30 bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800"
                >
                    <div className="absolute -right-4 top-6 z-40">
                        <button
                            onClick={toggleSidebar}
                            className="flex items-center justify-center w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
                        >
                            {isCollapsed ? (
                                <IconChevronRight size={16} />
                            ) : (
                                <IconChevronLeft size={16} />
                            )}
                        </button>
                    </div>
                    <nav
                        className={`flex-1 pt-4 pb-6 mt-4 space-y-3 overflow-y-auto no-scrollbar ${isCollapsed ? "px-3" : "px-5"}`}
                    >
                        {nav.map((item) => {
                            const Icon = item.icon;
                            const active = currentPath === item.href;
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
                                                : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                                        } ${isCollapsed ? "justify-center px-0" : ""}`}
                                    >
                                        <div className="relative flex items-center justify-center">
                                            <Icon
                                                size={24}
                                                className={`shrink-0 ${active ? "text-sky-600 dark:text-sky-400" : "text-slate-400"}`}
                                            />
                                            {item.href === "/chat" &&
                                                unreadChatCount > 0 && (
                                                    <div
                                                        className={`absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold px-1 min-w-[16px] text-center rounded-full border-2 border-white dark:border-[#0F172A] ${isCollapsed ? "" : "transform scale-90"}`}
                                                    >
                                                        {unreadChatCount > 99
                                                            ? "99+"
                                                            : unreadChatCount}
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

                    <div className="p-5 border-t border-slate-200 dark:border-slate-800">
                        <div
                            className={`flex items-center ${isCollapsed ? "justify-center" : "gap-4"} transition-all duration-300`}
                        >
                            <div className="w-10 h-10 shrink-0 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-400 flex items-center justify-center font-bold text-lg shadow-sm border border-sky-200 dark:border-sky-800/50">
                                {(fullName || user?.user_metadata?.full_name || "T")[0]}
                            </div>
                            <AnimatePresence>
                                {!isCollapsed && (
                                    <motion.div
                                        initial={{ opacity: 0, width: 0 }}
                                        animate={{ opacity: 1, width: "auto" }}
                                        exit={{ opacity: 0, width: 0 }}
                                        className="min-w-0 flex-1 overflow-hidden whitespace-nowrap"
                                    >
                                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                            {fullName || user?.user_metadata?.full_name ||
                                                "Teacher"}
                                        </p>
                                        <p className="text-xs text-slate-500 truncate">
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
                    className="flex-1 flex flex-col h-full w-full overflow-y-auto relative"
                >
                    <div className="flex-1 w-full mx-auto flex flex-col min-h-0">
                        <AnimatePresence mode="wait">
                            {children}
                        </AnimatePresence>
                    </div>
                </motion.main>
            </div>
        </div>
    );
}

export default function TeacherLayoutWrapper({
    children,
}: {
    children: ReactNode;
}) {
    return (
        <TeacherProvider>
            <NotificationProvider>
                <ChatProvider>
                    <DashboardLayout>{children}</DashboardLayout>
                </ChatProvider>
            </NotificationProvider>
        </TeacherProvider>
    );
}
