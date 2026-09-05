"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Group,
    Text,
    ActionIcon,
    Tooltip,
    Avatar,
    Menu,
    Popover,
    Indicator,
    ScrollArea,
    Button,
    ThemeIcon,
} from "@mantine/core";
import { useMantineColorScheme } from "@mantine/core";
import { shortId } from "@/lib/shortId";
import {
    IconSun,
    IconMoon,
    IconLogout,
    IconUser,
    IconMenu2,
    IconChevronDown,
    IconBell,
    IconBellOff,
    IconArrowRight,
} from "@tabler/icons-react";
import Image from "next/image";
import { Poppins } from "next/font/google";
import { supabase, rewriteAssetUrl } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useNotifications } from "@/hooks/useNotifications";
import { IconRocket } from "@tabler/icons-react";
import { notifCategoryMeta, timeAgo } from "@/lib/notificationDisplay";

const Logo = require("@public/logo.png");
const poppins = Poppins({
    weight: ["700", "800"],
    subsets: ["latin"],
    display: "swap",
});

type PortalSession = {
    access_token: string;
    user: {
        id?: string;
        email?: string;
        user_metadata?: {
            full_name?: string;
            avatar_url?: string;
            role?: string;
        };
    };
};

interface GlobalNavbarProps {
    session?: PortalSession;
    /** Signed URL from /auth/me (see StudentContext) — Supabase's own
     * user_metadata.avatar_url is never actually set by anything in this
     * app, so that field alone was always undefined here. */
    avatarUrl?: string | null;
    onLogout: () => void;
    toggleSidebar?: () => void;
    /** Student-only: shows an "Upgrade" CTA into course-selection when they already have an active paid course. */
    showUpgrade?: boolean;
    onOpenMobileMenu?: () => void;
}

export default function GlobalNavbar({
    session,
    avatarUrl,
    onLogout,
    toggleSidebar,
    showUpgrade,
    onOpenMobileMenu,
}: GlobalNavbarProps) {
    const { colorScheme, toggleColorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";

    const displayName =
        session?.user?.user_metadata?.full_name ??
        session?.user?.email ??
        "Account";
    // First name only in the navbar pill — see host's GlobalNavbar.tsx's
    // identical comment for why (no safe max-width for a full name).
    const firstName = displayName.split(" ")[0];
    const initials = displayName.charAt(0).toUpperCase();

    const { notifications, unreadCount, markRead } = useNotifications();
    const router = useRouter();

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        if (n.category === "CHAT" && n.metadata?.conversationId) {
            router.push(`/chat?convId=${n.metadata.conversationId}`);
        } else if (n.category === "CLASS" || n.category === "SCHEDULE") {
            router.push(
                n.metadata?.classId
                    ? `/schedule?highlight=${n.metadata.classId}`
                    : `/schedule`,
            );
        } else if (n.category === "EXAM") {
            router.push(
                n.metadata?.examId
                    ? `/exercises?highlight=${n.metadata.examId}`
                    : `/exercises`,
            );
        } else if (n.category === "ENROLLMENT") {
            router.push(
                n.metadata?.batchId
                    ? `/batches?highlight=${n.metadata.batchId}`
                    : `/batches`,
            );
        } else if (n.category === "BATCH") {
            router.push(`/batches?tab=change-request`);
        } else if (n.category === "SYSTEM" && n.metadata?.ticketId) {
            router.push(`/support?highlight=${n.metadata.ticketId}`);
        } else if (n.category === "BROADCAST" && n.metadata?.url) {
            router.push(n.metadata.url);
        }
    };

    return (
        <header
            style={{
                height: 64,
                flexShrink: 0,
                zIndex: 40,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 24px",
                backgroundColor: isDark ? "#0F172A" : colors.surfaceCard,
                borderBottom: `1px solid ${isDark ? "#1E3A4F" : colors.border}`,
            }}
        >
            <Group gap={12}>
                <ActionIcon
                    variant="subtle"
                    color="gray"
                    size="lg"
                    className="lg:!hidden"
                    onClick={onOpenMobileMenu}
                    style={{ borderRadius: 10 }}
                    aria-label="Open menu"
                >
                    <IconMenu2 size={18} />
                </ActionIcon>
                <Group
                    gap={8}
                    onClick={() => router.push("/")}
                    style={{ cursor: "pointer" }}
                >
                    <div
                        className="shrink-0 flex items-center justify-center rounded-lg bg-[#010824] dark:bg-transparent"
                        style={{ width: 32, height: 32 }}
                    >
                        <Image src={Logo} alt="Logo" width={26} height={26} />
                    </div>
                    <Text
                        visibleFrom="sm"
                        className={poppins.className}
                        style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: isDark ? "#E0F2FE" : colors.textPrimary,
                        }}
                    >
                        Flex<span style={{ color: colors.primary }}>tudy</span>
                        <span
                            style={{
                                fontSize: 12,
                                fontWeight: 500,
                                color: colors.textMuted,
                                marginLeft: 8,
                            }}
                        >
                            Learn
                        </span>
                    </Text>
                </Group>
            </Group>

            <Group gap={8}>
                {showUpgrade && (
                    <Button
                        variant="light"
                        color="ocean"
                        size="sm"
                        radius="md"
                        leftSection={<IconRocket size={16} />}
                        onClick={() => router.push("/course-selection?mode=upgrade")}
                        visibleFrom="sm"
                    >
                        Upgrade
                    </Button>
                )}

                <Tooltip label={isDark ? "Light mode" : "Dark mode"} withArrow>
                    <ActionIcon
                        variant="subtle"
                        color="gray"
                        size="lg"
                        onClick={() => toggleColorScheme()}
                        style={{ borderRadius: 10 }}
                        aria-label="Toggle theme"
                    >
                        {isDark ? (
                            <IconSun size={18} />
                        ) : (
                            <IconMoon size={18} />
                        )}
                    </ActionIcon>
                </Tooltip>

                <Popover
                    width={400}
                    position="bottom-end"
                    withArrow
                    shadow="lg"
                    radius="lg"
                >
                    <Popover.Target>
                        <Indicator
                            label={unreadCount > 0 ? unreadCount : undefined}
                            size={16}
                            offset={4}
                            color="red"
                            disabled={unreadCount === 0}
                        >
                            <ActionIcon
                                variant="subtle"
                                color="gray"
                                size="lg"
                                style={{ borderRadius: 10 }}
                            >
                                <IconBell size={18} />
                            </ActionIcon>
                        </Indicator>
                    </Popover.Target>
                    <Popover.Dropdown
                        p={0}
                        style={{
                            backgroundColor: isDark ? "#112233" : "#FFFFFF",
                            borderColor: isDark ? "#1E3A4F" : colors.border,
                            overflow: "hidden",
                        }}
                    >
                        <Group
                            justify="space-between"
                            px="md"
                            py="sm"
                            style={{
                                borderBottom: `1px solid ${isDark ? "#1E3A4F" : colors.border}`,
                            }}
                        >
                            <Group gap={8}>
                                <Text
                                    fw={700}
                                    size="sm"
                                    style={{
                                        color: isDark
                                            ? "#E0F2FE"
                                            : colors.textPrimary,
                                    }}
                                >
                                    Notifications
                                </Text>
                                {unreadCount > 0 && (
                                    <Text size="xs" c="ocean" fw={600}>
                                        {unreadCount} new
                                    </Text>
                                )}
                            </Group>
                        </Group>
                        <ScrollArea.Autosize mah={380}>
                            {notifications.length === 0 ? (
                                <div
                                    style={{
                                        padding: "40px 16px",
                                        textAlign: "center",
                                    }}
                                >
                                    <IconBellOff
                                        size={28}
                                        style={{
                                            color: colors.textMuted,
                                            opacity: 0.4,
                                            marginBottom: 10,
                                        }}
                                    />
                                    <Text
                                        size="sm"
                                        fw={500}
                                        style={{ color: colors.textMuted }}
                                    >
                                        You're all caught up
                                    </Text>
                                    <Text
                                        size="xs"
                                        mt={2}
                                        style={{ color: colors.textMuted }}
                                    >
                                        No notifications yet
                                    </Text>
                                </div>
                            ) : (
                                <div
                                    style={{
                                        display: "flex",
                                        flexDirection: "column",
                                    }}
                                >
                                    {notifications.slice(0, 8).map((n) => {
                                        const meta = notifCategoryMeta(n.category);
                                        const Icon = meta.icon;
                                        return (
                                            <div
                                                key={n.id}
                                                style={{
                                                    padding: "12px 16px",
                                                    borderBottom: `1px solid ${isDark ? "#1E3A4F" : "#F1F5F9"}`,
                                                    backgroundColor: n.read
                                                        ? "transparent"
                                                        : isDark
                                                          ? "rgba(56, 189, 248, 0.06)"
                                                          : "#F0F9FF",
                                                    display: "flex",
                                                    gap: 12,
                                                    alignItems: "flex-start",
                                                    cursor: "pointer",
                                                }}
                                                onClick={() =>
                                                    handleNotificationClick(n)
                                                }
                                            >
                                                <ThemeIcon
                                                    size={34}
                                                    radius="xl"
                                                    variant="light"
                                                    color={meta.color}
                                                    style={{ flexShrink: 0 }}
                                                >
                                                    <Icon size={16} />
                                                </ThemeIcon>
                                                <div
                                                    style={{
                                                        flex: 1,
                                                        minWidth: 0,
                                                    }}
                                                >
                                                    <Group
                                                        justify="space-between"
                                                        gap={8}
                                                        wrap="nowrap"
                                                    >
                                                        <Text
                                                            size="sm"
                                                            fw={600}
                                                            style={{
                                                                color: isDark
                                                                    ? "#E0F2FE"
                                                                    : colors.textPrimary,
                                                            }}
                                                        >
                                                            {n.title}
                                                        </Text>
                                                        {!n.read && (
                                                            <div
                                                                style={{
                                                                    width: 8,
                                                                    height: 8,
                                                                    borderRadius: 999,
                                                                    backgroundColor:
                                                                        colors.primary,
                                                                    flexShrink: 0,
                                                                    marginTop: 4,
                                                                }}
                                                            />
                                                        )}
                                                    </Group>
                                                    <Text
                                                        size="xs"
                                                        lineClamp={2}
                                                        style={{
                                                            color: isDark
                                                                ? "#7FAECC"
                                                                : colors.textMuted,
                                                            marginTop: 2,
                                                        }}
                                                    >
                                                        {n.message}
                                                    </Text>
                                                    <Text
                                                        size="10px"
                                                        style={{
                                                            color: colors.textMuted,
                                                            marginTop: 4,
                                                        }}
                                                    >
                                                        {timeAgo(n.createdAt)}
                                                    </Text>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </ScrollArea.Autosize>
                        <Group
                            justify="center"
                            p="sm"
                            style={{
                                borderTop: `1px solid ${isDark ? "#1E3A4F" : colors.border}`,
                            }}
                        >
                            <Button
                                variant="subtle"
                                color="ocean"
                                size="xs"
                                fullWidth
                                rightSection={<IconArrowRight size={14} />}
                                onClick={() => router.push("/notifications")}
                            >
                                View all notifications
                            </Button>
                        </Group>
                    </Popover.Dropdown>
                </Popover>

                {showUpgrade && (
                    <Tooltip label="Upgrade" withArrow>
                        <ActionIcon
                            variant="light"
                            color="ocean"
                            size="lg"
                            style={{ borderRadius: 10 }}
                            onClick={() => router.push("/course-selection?mode=upgrade")}
                            hiddenFrom="sm"
                        >
                            <IconRocket size={18} />
                        </ActionIcon>
                    </Tooltip>
                )}

                <Menu shadow="md" width={200} radius="md" position="bottom-end">
                    <Menu.Target>
                        <div style={{ cursor: "pointer", display: "flex", alignItems: "center" }}>
                            <Group
                                gap={8}
                                visibleFrom="sm"
                                style={{
                                    padding: "6px 12px",
                                    borderRadius: 20,
                                    border: `1px solid ${isDark ? "#1E3A4F" : colors.border}`,
                                    backgroundColor: isDark
                                        ? "#112233"
                                        : colors.surface,
                                }}
                            >
                                <Avatar
                                    src={
                                        avatarUrl
                                            ? rewriteAssetUrl(avatarUrl)
                                            : undefined
                                    }
                                    size={26}
                                    radius="xl"
                                    color="ocean"
                                >
                                    {initials}
                                </Avatar>
                                <Text
                                    size="sm"
                                    fw={500}
                                    style={{
                                        color: isDark
                                            ? "#E0F2FE"
                                            : colors.textPrimary,
                                        maxWidth: 170,
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {firstName}
                                    <Text span c="dimmed" fz="xs" ff="monospace" ml={4}>
                                        · {shortId(session?.user?.id)}
                                    </Text>
                                </Text>
                                <IconChevronDown
                                    size={14}
                                    color={colors.textMuted}
                                />
                            </Group>
                            <Avatar
                                hiddenFrom="sm"
                                src={
                                    avatarUrl
                                        ? rewriteAssetUrl(avatarUrl)
                                        : undefined
                                }
                                size={32}
                                radius="xl"
                                color="ocean"
                            >
                                {initials}
                            </Avatar>
                        </div>
                    </Menu.Target>
                    <Menu.Dropdown>
                        <Menu.Label>Account</Menu.Label>
                        <Menu.Item
                            leftSection={<IconUser size={14} />}
                            disabled
                            style={{ fontSize: 12 }}
                        >
                            {session?.user?.email}
                        </Menu.Item>
                        <Menu.Divider />
                        <Menu.Item
                            leftSection={<IconLogout size={14} />}
                            color="red"
                            onClick={onLogout}
                        >
                            Sign out
                        </Menu.Item>
                    </Menu.Dropdown>
                </Menu>
            </Group>
        </header>
    );
}
