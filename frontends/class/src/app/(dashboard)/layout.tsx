"use client";
import { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { useStudent, StudentProvider } from "@/modules/student/StudentContext";
import { supabase, getLoginUrl } from "@/lib/portal";
import GlobalNavbar from "@/components/GlobalNavbar";
import { ChatProvider } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";

function DashboardLayout({ children }: { children: ReactNode }) {
    const { session, avatarUrl } = useStudent();

    const onLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    return (
        <div className="h-[100dvh] bg-slate-50 dark:bg-[#0B1121] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans">
            <GlobalNavbar session={session} avatarUrl={avatarUrl} onLogout={onLogout} />

            <main className="flex flex-col w-full overflow-y-auto relative mt-[104px] h-[calc(100dvh-104px)] [scrollbar-gutter:stable]">
                <div className="flex-1 w-full mx-auto flex flex-col min-h-0">
                    <AnimatePresence mode="wait">{children}</AnimatePresence>
                </div>
            </main>
        </div>
    );
}

export default function StudentLayoutWrapper({ children }: { children: ReactNode }) {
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
