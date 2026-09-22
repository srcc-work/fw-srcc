"use client";
import React, { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import AdminTopNav from "@/components/nav/AdminTopNav";
import { useAdmin, AdminProvider } from "@/modules/admin/AdminContext";
import { supabase, getLoginUrl } from "@/lib/portal";
import { useChat, ChatProvider } from "@/hooks/useChat";
import { NotificationProvider } from "@/hooks/useNotifications";
import { LoadingScreen } from "@/components/LoadingScreen";

function DashboardLayout({ children }: { children: ReactNode }) {
    const { session, fullName, loading } = useAdmin();
    const { conversations } = useChat();
    const unreadChatCount = conversations.reduce(
        (acc, c) => acc + c.unreadCount,
        0,
    );

    const onLogout = async () => {
        await supabase.signOut();
        window.location.href = getLoginUrl();
    };

    if (loading) {
        // LoadingScreen is safe pre-hydration for the same reason the old
        // spinner had to avoid `c` (the colorScheme-branched palette): it never
        // conditionally picks between two different static objects based on
        // client-only state, so server and client render the same markup.
        return <LoadingScreen />;
    }

    return (
        <div className="h-screen bg-[var(--surface)] text-[var(--text-primary)] flex flex-col overflow-hidden font-sans">
            <AdminTopNav
                session={session || undefined}
                fullName={fullName}
                onLogout={onLogout}
                unreadChatCount={unreadChatCount}
            />

            <main className="overflow-y-auto mt-[104px] h-[calc(100vh-104px)]">
                <AnimatePresence mode="wait">{children}</AnimatePresence>
            </main>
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
