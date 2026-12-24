"use client";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { LiveSync } from "@/components/LiveSync";
import { FlowBar } from "@/components/workflow/FlowBar";
import { ScreenSlot } from "@/components/ui/Modal";
import { LoadingScreen } from "@/components/LoadingScreen";
import { PageHeading } from "@/components/nav/PageHeading";
import { PortalNav } from "@/components/nav/PortalNav";
import { HOME } from "@/components/nav/navConfig";
import { ChatProvider, useChat } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";
import { getLoginUrl, supabase } from "@/lib/portal";
import { AdminProvider, useAdmin } from "@/modules/admin/AdminContext";

function Shell({ children }: { children: ReactNode }) {
    const { session, fullName, loading } = useAdmin();
    const { conversations } = useChat();
    const pathname = usePathname();

    const signOut = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    if (loading) return <LoadingScreen />;

    return (
        <div className="h-[100dvh] overflow-hidden bg-[var(--surface)] font-sans text-[var(--text-primary)]">
            <LiveSync />
            <PortalNav session={session} fullName={fullName} onLogout={signOut} unreadChatCount={conversations.reduce((n, c) => n + c.unreadCount, 0)} />
            <main className="portal-page mt-[104px] h-[calc(100dvh-104px)] overflow-y-auto"><FlowBar /><div className="page-body">
                {pathname !== HOME && <PageHeading key={pathname} />}
                {children}
            </div><ScreenSlot /></main>
        </div>
    );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
    return (
        <AdminProvider>
            <NotificationProvider>
                <ChatProvider><Shell>{children}</Shell></ChatProvider>
            </NotificationProvider>
        </AdminProvider>
    );
}
