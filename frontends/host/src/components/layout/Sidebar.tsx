"use client";

import { NavLink, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { motion, AnimatePresence } from "motion/react";
import {
    IconLayoutDashboard,
    IconCalendar,
    IconUsers,
    IconCreditCard,
    IconBook,
    IconFileText,
    IconUser,
    IconVideo,
    IconChevronLeft,
    IconChevronRight,
} from "@tabler/icons-react";
import { colors, typography } from "@/theme/tokens";

export interface SidebarNavItem {
    id: string;
    label: string;
    icon: React.ComponentType<{ size?: number; color?: string }>;
    badge?: number;
}

export interface SidebarProps {
    items: SidebarNavItem[];
    activeId: string;
    onNavigate: (id: string) => void;
    isCollapsed: boolean;
    onToggle: () => void;
    /** Portal display name shown at top when expanded */
    portalName?: string;
}

/**
 * Collapsible sidebar — 240px open / 60px icon-only closed.
 * Motion spring animation, Tabler icons, Ocean Depth tokens.
 * Designed to work with the AppShell layout.
 */
export function Sidebar({
    items,
    activeId,
    onNavigate,
    isCollapsed,
    onToggle,
    portalName,
}: SidebarProps) {
    return (
        <motion.aside
            initial={false}
            animate={{ width: isCollapsed ? 60 : 240 }}
            transition={{ type: "spring", stiffness: 180, damping: 24 }}
            style={{
                position: "fixed",
                top: 64, // below TopNav
                bottom: 0,
                left: 0,
                zIndex: 30,
                display: "flex",
                flexDirection: "column",
                backgroundColor: colors.surfaceCard,
                borderRight: `1px solid ${colors.border}`,
                overflow: "visible",
            }}
        >
            {/* Collapse toggle */}
            <button
                onClick={onToggle}
                style={{
                    position: "absolute",
                    top: "50%",
                    transform: "translateY(-50%)",
                    right: -14,
                    zIndex: 40,
                    boxShadow: "0 2px 5px rgba(0,0,0,0.1)",
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    border: `1px solid ${colors.border}`,
                    backgroundColor: colors.surfaceCard,
                    color: colors.textMuted,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    transition: "150ms ease",
                }}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
                {isCollapsed ? (
                    <IconChevronRight size={14} />
                ) : (
                    <IconChevronLeft size={14} />
                )}
            </button>

            {/* Nav items */}
            <ScrollArea flex={1} scrollbarSize={4}>
                <Stack gap={4} p={isCollapsed ? "8px" : "12px"}>
                    {items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeId === item.id;

                        const content = (
                            <motion.div
                                key={item.id}
                                onClick={() => onNavigate(item.id)}
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 12,
                                    padding: isCollapsed
                                        ? "10px 0"
                                        : "10px 12px",
                                    borderRadius: "10px",
                                    cursor: "pointer",
                                    justifyContent: isCollapsed
                                        ? "center"
                                        : "flex-start",
                                    backgroundColor: isActive
                                        ? "#E0F2FE"
                                        : "transparent",
                                    color: isActive
                                        ? colors.primary
                                        : colors.textMuted,
                                    transition:
                                        "background-color 150ms ease, color 150ms ease",
                                    userSelect: "none",
                                }}
                                whileHover={{
                                    backgroundColor: isActive
                                        ? "#E0F2FE"
                                        : colors.surface,
                                }}
                            >
                                <div
                                    style={{
                                        position: "relative",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                    }}
                                >
                                    <Icon
                                        size={20}
                                        color={
                                            isActive
                                                ? colors.primary
                                                : colors.textMuted
                                        }
                                    />
                                    {!!item.badge && item.badge > 0 && (
                                        <div
                                            style={{
                                                position: "absolute",
                                                top: -6,
                                                right: -6,
                                                backgroundColor: "#ef4444",
                                                color: "white",
                                                fontSize: "9px",
                                                fontWeight: "bold",
                                                borderRadius: "10px",
                                                padding: "0 4px",
                                                minWidth: "14px",
                                                textAlign: "center",
                                                lineHeight: "14px",
                                                border: `2px solid ${isActive ? "#E0F2FE" : "transparent"}`,
                                            }}
                                        >
                                            {item.badge > 99
                                                ? "99+"
                                                : item.badge}
                                        </div>
                                    )}
                                </div>
                                <AnimatePresence>
                                    {!isCollapsed && (
                                        <motion.span
                                            initial={{ opacity: 0, width: 0 }}
                                            animate={{
                                                opacity: 1,
                                                width: "auto",
                                            }}
                                            exit={{ opacity: 0, width: 0 }}
                                            transition={{ duration: 0.15 }}
                                            style={{
                                                fontSize: `${typography.scale.sm}px`,
                                                fontWeight:
                                                    typography.weights.medium,
                                                whiteSpace: "nowrap",
                                                overflow: "visible",
                                                letterSpacing:
                                                    typography.letterSpacing.ui,
                                                color: isActive
                                                    ? colors.primary
                                                    : colors.textMuted,
                                            }}
                                        >
                                            {item.label}
                                        </motion.span>
                                    )}
                                </AnimatePresence>
                            </motion.div>
                        );

                        if (isCollapsed) {
                            return (
                                <Tooltip
                                    key={item.id}
                                    label={item.label}
                                    position="right"
                                    withArrow
                                >
                                    {content}
                                </Tooltip>
                            );
                        }
                        return <div key={item.id}>{content}</div>;
                    })}
                </Stack>
            </ScrollArea>
        </motion.aside>
    );
}
