"use client";
import { useEffect, useState, ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
    IconLayoutDashboard,
    IconChevronLeft,
    IconChevronRight,
    IconCalendarTime,
    IconClipboardList,
    IconMessageCircle,
    IconSettings,
    IconVideo,
    IconBooks,
    IconBell,
    IconLifebuoy,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import { Drawer, Stack } from "@mantine/core";
import { useStudent, StudentProvider } from "@/modules/student/StudentContext";
import { supabase, getLoginUrl } from "@/lib/portal";
import GlobalNavbar from "@/components/GlobalNavbar";
import { useChat, ChatProvider } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";

function DashboardLayout({ children }: { children: ReactNode }) {
    const { session, user, trialStatus, avatarUrl } = useStudent();
    const router = useRouter();
    const currentPath = usePathname();
    const { conversations } = useChat();
    const unreadChatCount = conversations.reduce(
        (acc, c) => acc + c.unreadCount,
        0,
    );

    const locked = !!trialStatus?.locked;
    // A locked-out student (exhausted trial, no active course) still needs a
    // way to manage their account and to reach a human — don't trap them on
    // course-selection with literally no other page reachable.
    const ALLOWED_WHEN_LOCKED = ["/course-selection", "/profile", "/support", "/notifications"];
    useEffect(() => {
        if (locked && !ALLOWED_WHEN_LOCKED.includes(currentPath)) {
            router.replace("/course-selection");
        }
    }, [locked, currentPath, router]);

    const onLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    const [isCollapsed, setIsCollapsed] = useState(() => {
        if (typeof window !== "undefined") {
            return localStorage.getItem("student-sidebar-collapsed") === "true";
        }
        return false;
    });
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    useEffect(() => {
        const saved = localStorage.getItem("student-sidebar-collapsed");
        if (saved !== null) setIsCollapsed(saved === "true");
    }, []);

    const toggleSidebar = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem("student-sidebar-collapsed", String(next));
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
        { href: "/", icon: IconLayoutDashboard, label: "Dashboard" },
        { href: "/batches", icon: IconBooks, label: "My Batches" },
        { href: "/schedule", icon: IconCalendarTime, label: "Schedule" },
        { href: "/exercises", icon: IconClipboardList, label: "Exercises" },
        { href: "/recordings", icon: IconVideo, label: "Recordings" },
        { href: "/chat", icon: IconMessageCircle, label: "Chat" },
        { href: "/notifications", icon: IconBell, label: "Notifications" },
        { href: "/support", icon: IconLifebuoy, label: "Support" },
        { href: "/profile", icon: IconSettings, label: "Settings" },
    ];
    // Locked-out students only get the two pages they're actually allowed to
    // open — everything else is hidden from the nav entirely rather than
    // shown greyed-out and unclickable.
    const visibleNav = locked
        ? nav.filter((item) => ALLOWED_WHEN_LOCKED.includes(item.href))
        : nav;

    return (
        <div className="h-[100dvh] bg-slate-50 dark:bg-[#0B1121] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans">
            <GlobalNavbar
                session={session}
                avatarUrl={avatarUrl}
                onLogout={onLogout}
                toggleSidebar={toggleSidebar}
                onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
                showUpgrade={!!trialStatus?.hasActiveCourse}
            />

            <Drawer
                opened={isMobileMenuOpen}
                onClose={() => setIsMobileMenuOpen(false)}
                title="Menu"
                position="left"
                size="xs"
                padding="md"
                hiddenFrom="lg"
            >
                <Stack gap="sm">
                    {visibleNav.map((item) => {
                        const Icon = item.icon;
                        const active = currentPath === item.href;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className={`flex items-center min-h-[3rem] px-4 rounded-xl transition-all text-sm font-medium ${
                                    active
                                        ? "bg-sky-50 text-sky-700 dark:bg-sky-900/40 dark:text-sky-400"
                                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white"
                                }`}
                            >
                                <Icon
                                    size={24}
                                    className={`shrink-0 ${active ? "text-sky-600 dark:text-sky-400" : "text-slate-400"}`}
                                />
                                <span className="ml-4 truncate text-[15px]">{item.label}</span>
                                {item.href === "/chat" && unreadChatCount > 0 && (
                                    <div className="ml-auto bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full border-2 border-white dark:border-[#0F172A]">
                                        {unreadChatCount > 99 ? "99+" : unreadChatCount}
                                    </div>
                                )}
                            </Link>
                        );
                    })}
                </Stack>
            </Drawer>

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
                        className={`flex-1 pt-6 pb-6 mt-2 space-y-3 overflow-y-auto no-scrollbar ${isCollapsed ? "px-3" : "px-5"}`}
                    >
                        {visibleNav.map((item) => {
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
                                {
                                    (session?.user?.user_metadata?.full_name ||
                                        "S")[0]
                                }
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
                                            {session?.user?.user_metadata
                                                ?.full_name || "Student"}
                                        </p>
                                        <p className="text-xs text-slate-500 truncate">
                                            {session?.user?.email}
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
                    className="flex-1 flex flex-col h-full w-full overflow-y-auto relative [scrollbar-gutter:stable]"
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

export default function StudentLayoutWrapper({
    children,
}: {
    children: ReactNode;
}) {
    return (
        <StudentProvider>
            <NotificationProvider>
                <ChatProvider>
                    <DashboardLayout>{children}</DashboardLayout>
                </ChatProvider>
            </NotificationProvider>
        </StudentProvider>
    );
}
