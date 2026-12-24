"use client";
import type { ReactNode } from "react";
import { LiveSync } from "@/components/LiveSync";
import { FlowBar } from "@/components/workflow/FlowBar";
import { ScreenSlot } from "@/components/ui/Modal";
import { PortalNav } from "@/components/nav/PortalNav";
import { ChatProvider, useChat } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";
import { getLoginUrl, supabase } from "@/lib/portal";
import { TeacherProvider, useTeacher } from "@/modules/teacher/TeacherContext";

function Shell({ children }: { children: ReactNode }) {
    const { session, avatarUrl, fullName } = useTeacher();
    const { conversations } = useChat();

    const signOut = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    return (
        <div className="h-[100dvh] overflow-hidden bg-[var(--surface)] font-sans text-slate-900 dark:text-slate-100">
            <LiveSync />
            <PortalNav session={session} avatarUrl={avatarUrl} fullName={fullName} onLogout={signOut} unreadChatCount={conversations.reduce((n, c) => n + c.unreadCount, 0)} />
            <main className="portal-page mt-[104px] h-[calc(100dvh-104px)] overflow-y-auto"><FlowBar /><div className="page-body">{children}</div><ScreenSlot /></main>
        </div>
    );
}

export default function TeacherLayout({ children }: { children: ReactNode }) {
    return (
        <TeacherProvider>
            <NotificationProvider>
                <ChatProvider><Shell>{children}</Shell></ChatProvider>
            </NotificationProvider>
        </TeacherProvider>
    );
}
