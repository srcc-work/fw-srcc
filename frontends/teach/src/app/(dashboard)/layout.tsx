"use client";
import { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import TeachTopNav from "@/components/nav/TeachTopNav";
import { useTeacher, TeacherProvider } from "@/modules/teacher/TeacherContext";
import { supabase, getLoginUrl } from "@/lib/portal";
import { useChat, ChatProvider } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";

function DashboardLayout({ children }: { children: React.ReactNode }) {
    const { session, avatarUrl, fullName } = useTeacher();
    const { conversations } = useChat();
    const unreadChatCount = conversations.reduce(
        (acc, c) => acc + c.unreadCount,
        0,
    );

    const onLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    return (
        <div className="h-[100dvh] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans">
            <TeachTopNav
                session={session}
                avatarUrl={avatarUrl}
                fullName={fullName}
                onLogout={onLogout}
                unreadChatCount={unreadChatCount}
            />

            <main className="overflow-y-auto mt-[104px] h-[calc(100dvh-104px)]">
                <AnimatePresence mode="wait">{children}</AnimatePresence>
            </main>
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
