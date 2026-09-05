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
    CopyButton,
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
    IconCopy,
    IconCheck,
} from "@tabler/icons-react";
import Image from "next/image";
import { Poppins } from "next/font/google";
import { supabase, rewriteAssetUrl } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useNotifications } from "@/hooks/useNotifications";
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
        user_metadata?: { full_name?: string; avatar_url?: string };
    };
};

export default function GlobalNavbar({
    session,
    fullName,
    onLogout,
    toggleSidebar,
}: {
    session?: PortalSession;
    // Live DB-backed name — see AdminContext's doc comment on why this takes
    // priority over session.user.user_metadata.full_name (a JWT claim that
    // goes stale on rename until the token itself refreshes).
    fullName?: string;
    onLogout: () => void;
    toggleSidebar?: () => void;
}) {
    const { colorScheme, toggleColorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const displayName =
        fullName ??
        session?.user?.user_metadata?.full_name ??
        session?.user?.email ??
        "Admin";
    // First name only in the navbar pill — see host's GlobalNavbar.tsx's
    // identical comment for why (no safe max-width for a full name).
    const firstName = displayName.split(" ")[0];
    const avatarUrl = session?.user?.user_metadata?.avatar_url;

    const { notifications, unreadCount, markRead } = useNotifications();
    const router = useRouter();

    // Which batches-page tab each request type actually lands a row on — the
    // page used to always force "demo-requests" on any ?highlight=, which was
    // wrong for a bundle purchase (pending-approval) or a batch-change request
    // (change-requests), so those notifications silently landed on the wrong
    // tab with nothing highlighted. See ENROLLMENT_TAB_BY_TYPE below.
    const ENROLLMENT_TAB_BY_TYPE: Record<string, string> = {
        NEW_DEMO_REQUEST: "demo-requests",
        NEW_BATCH_REQUEST: "demo-requests",
        NEW_BUNDLE_PURCHASE: "pending-approval",
    };

    const handleNotificationClick = (n: any) => {
        markRead(n.id);
        if (n.category === "CHAT" && n.metadata?.conversationId) {
            router.push(`/chat?convId=${n.metadata.conversationId}`);
        } else if (n.category === "EXAM") {
            router.push(`/exercises`);
        } else if (n.category === "ENROLLMENT") {
            if (n.metadata?.requestId) {
                const tab = ENROLLMENT_TAB_BY_TYPE[n.type];
                router.push(
                    `/batches?highlight=${n.metadata.requestId}${tab ? `&tab=${tab}` : ""}`,
                );
            } else {
                router.push(`/batches`);
            }
        } else if (n.category === "BATCH") {
            router.push(
                n.metadata?.requestId
                    ? `/batches?highlight=${n.metadata.requestId}&tab=change-requests`
                    : `/batches?tab=change-requests`,
            );
        } else if (n.category === "SYSTEM") {
            if (n.metadata?.ticketId) {
                router.push(`/support-tickets?highlight=${n.metadata.ticketId}`);
            } else if (n.metadata?.applicationId) {
                router.push(`/teachers?highlight=${n.metadata.applicationId}`);
            } else if (n.type === "AUDIT_LOG") {
                router.push(`/audit-logs`);
            }
        } else if (n.category === "BROADCAST" && n.metadata?.url) {
            router.push(n.metadata.url);
        }
    };

    return (
        <header
            style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                height: 64,
                zIndex: 40,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 24px",
                backgroundColor: isDark
                    ? colors.dark.surfaceCard
                    : colors.primary,
                borderBottom: `1px solid ${isDark ? colors.dark.border : "transparent"}`,
                boxShadow: isDark ? "none" : "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
            }}
        >
            <Group gap={12}>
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
                        className={poppins.className}
                        style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: isDark ? "#E0F2FE" : "#FFFFFF",
                        }}
                    >
                        Flex
                        <span
                            style={{
                                color: isDark ? colors.primary : "#E0F2FE",
                            }}
                        >
                            tudy
                        </span>
                        <span
                            style={{
                                fontSize: 12,
                                fontWeight: 500,
                                color: isDark ? colors.textMuted : "#E0F2FE",
                                marginLeft: 8,
                                opacity: 0.9,
                            }}
                        >
                            Admin
                        </span>
                    </Text>
                </Group>
            </Group>

            <Group gap={8}>
                <Tooltip label={isDark ? "Light mode" : "Dark mode"} withArrow>
                    <ActionIcon
                        variant="light"
                        size="lg"
                        onClick={() => toggleColorScheme()}
                        style={{
                            borderRadius: 10,
                            color: isDark ? "#E0F2FE" : "#FFFFFF",
                        }}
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
                                variant="light"
                                size="lg"
                                style={{
                                    borderRadius: 10,
                                    color: isDark ? "#E0F2FE" : "#FFFFFF",
                                }}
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
                                variant="light"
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

                <Menu shadow="md" width={180} radius="md" position="bottom-end">
                    <Menu.Target>
                        <Group
                            gap={8}
                            style={{
                                cursor: "pointer",
                                padding: "6px 12px",
                                borderRadius: 20,
                                border: `1px solid ${isDark ? "#1E3A4F" : "rgba(255,255,255,0.2)"}`,
                                backgroundColor: isDark
                                    ? "#112233"
                                    : "rgba(255,255,255,0.1)",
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
                                {displayName.charAt(0).toUpperCase()}
                            </Avatar>
                            <Text
                                size="sm"
                                fw={500}
                                style={{
                                    color: isDark ? "#E0F2FE" : "#FFFFFF",
                                    maxWidth: 150,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {firstName}
                                <Text
                                    span
                                    fz="xs"
                                    ff="monospace"
                                    ml={4}
                                    style={{
                                        color: isDark
                                            ? "#7FAECC"
                                            : "rgba(255,255,255,0.75)",
                                    }}
                                >
                                    · {shortId(session?.user?.id)}
                                </Text>
                            </Text>
                            <IconChevronDown
                                size={14}
                                color={
                                    isDark
                                        ? colors.textMuted
                                        : "rgba(255,255,255,0.7)"
                                }
                            />
                        </Group>
                    </Menu.Target>
                    <Menu.Dropdown>
                        <Menu.Item
                            leftSection={<IconUser size={14} />}
                            disabled
                            style={{ fontSize: 12 }}
                        >
                            {session?.user?.email}
                        </Menu.Item>
                        <Menu.Item
                            disabled
                            style={{ fontSize: 12 }}
                            rightSection={
                                <CopyButton value={session?.user?.id || ""} timeout={1500}>
                                    {({ copied, copy }) => (
                                        <Tooltip label={copied ? "Copied" : "Copy full UID"}>
                                            <ActionIcon
                                                variant="subtle"
                                                color={copied ? "teal" : "gray"}
                                                size="sm"
                                                onClick={(e) => { e.stopPropagation(); copy(); }}
                                            >
                                                {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                                            </ActionIcon>
                                        </Tooltip>
                                    )}
                                </CopyButton>
                            }
                        >
                            Flextudy UID: {shortId(session?.user?.id)}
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
