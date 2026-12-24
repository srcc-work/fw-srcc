"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LiveSync } from "@/components/LiveSync";
import { FlowBar } from "@/components/workflow/FlowBar";
import { ScreenSlot } from "@/components/ui/Modal";
import { PageHeading } from "@/components/nav/PageHeading";
import { PortalNav } from "@/components/nav/PortalNav";
import { HOME } from "@/components/nav/navConfig";
import { ChatProvider, useChat } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";
import { getLoginUrl, supabase } from "@/lib/portal";
import { StudentProvider, useStudent } from "@/modules/student/StudentContext";

function Shell({ children }: { children: ReactNode }) {
    const { session, avatarUrl, fullName } = useStudent();
    const { conversations } = useChat();
    const pathname = usePathname();

    const signOut = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    return (
        <div className="h-[100dvh] overflow-hidden bg-[var(--surface)] font-sans text-slate-900 dark:text-slate-100">
            <LiveSync />
            <PortalNav session={session} avatarUrl={avatarUrl} fullName={fullName} onLogout={signOut} unreadChatCount={conversations.reduce((n, c) => n + c.unreadCount, 0)} />
            <main className="portal-page mt-[104px] flex h-[calc(100dvh-104px)] w-full flex-col overflow-y-auto [scrollbar-gutter:stable]"><FlowBar /><div className="page-body">
                {pathname !== HOME && <PageHeading key={pathname} />}
                {children}
            </div><ScreenSlot /></main>
        </div>
    );
}

export default function StudentLayout({ children }: { children: ReactNode }) {
    return (
        <StudentProvider>
            <NotificationProvider>
                <ChatProvider><Shell>{children}</Shell></ChatProvider>
            </NotificationProvider>
        </StudentProvider>
    );
}
