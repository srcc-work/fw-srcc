"use client";

import { MantineProvider, ColorSchemeScript } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { AnimatePresence } from "motion/react";
import { useState, useEffect, type ReactNode } from "react";
import { mantineTheme } from "@/theme/mantineTheme";
import { Sidebar, type SidebarNavItem } from "./Sidebar";
import { TopNav } from "./TopNav";

// Mantine CSS
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/charts/styles.css";

export interface AppShellLayoutProps {
    children: ReactNode;
    /** Navigation items for the sidebar */
    navItems: SidebarNavItem[];
    activeNavId: string;
    onNavigate: (id: string) => void;
    user?: {
        email?: string;
        user_metadata?: {
            full_name?: string;
            avatar_url?: string;
            role?: string;
        };
    };
    onLogout: () => void;
    breadcrumb?: ReactNode;
}

/**
 * Root authenticated layout.
 * Provides: MantineProvider → Notifications → TopNav → Sidebar → main content.
 * AnimatePresence wraps the children area for page transitions.
 */
export function AppShellLayout({
    children,
    navItems,
    activeNavId,
    onNavigate,
    user,
    onLogout,
    breadcrumb,
}: AppShellLayoutProps) {
    const [isCollapsed, setIsCollapsed] = useState(false);

    // Persist sidebar state
    useEffect(() => {
        const saved = localStorage.getItem("sidebar-collapsed");
        if (saved !== null) setIsCollapsed(saved === "true");
    }, []);

    const handleToggle = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem("sidebar-collapsed", String(next));
    };

    const sidebarWidth = isCollapsed ? 60 : 240;

    return (
        <MantineProvider theme={mantineTheme} defaultColorScheme="light">
            <Notifications position="top-right" />

            {/* Top navigation */}
            <TopNav user={user} onLogout={onLogout} breadcrumb={breadcrumb} />

            {/* Sidebar — desktop only */}
            <div className="hidden lg:block">
                <Sidebar
                    items={navItems}
                    activeId={activeNavId}
                    onNavigate={onNavigate}
                    isCollapsed={isCollapsed}
                    onToggle={handleToggle}
                />
            </div>

            {/* Main content area */}
            <main
                style={{
                    marginTop: 64, // below fixed TopNav
                    marginLeft: 0,
                    transition: "margin-left 200ms ease",
                    minHeight: "calc(100vh - 64px)",
                    backgroundColor: "var(--mantine-color-body)",
                    overflow: "auto",
                }}
                className="lg:ml-[var(--sidebar-width)]"
            >
                {/* CSS variable for sidebar width — used by main margin */}
                <style>{`:root { --sidebar-width: ${sidebarWidth}px; }`}</style>

                <div style={{ padding: "24px 32px", maxWidth: "100%" }}>
                    <AnimatePresence mode="wait">{children}</AnimatePresence>
                </div>
            </main>
        </MantineProvider>
    );
}
