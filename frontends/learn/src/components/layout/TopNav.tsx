"use client";

import {
    Group,
    Text,
    Menu,
    Avatar,
    ActionIcon,
    useMantineColorScheme,
    Tooltip,
} from "@mantine/core";
import {
    IconSun,
    IconMoon,
    IconLogout,
    IconUser,
    IconChevronDown,
} from "@tabler/icons-react";
import Image from "next/image";
import { Poppins } from "next/font/google";
import { colors, typography } from "@/theme/tokens";

// Poppins brand font for logo
const poppins = Poppins({
    weight: ["600", "700", "800"],
    subsets: ["latin"],
    display: "swap",
});

// Logo — works in any portal that has the public/logo.png
let LogoSrc: string | null = null;
try {
    // Dynamic require so portals without the file don't crash
    LogoSrc = require("@/../../public/logo.png").default ?? null;
} catch {
    LogoSrc = null;
}

export interface TopNavProps {
    /** Supabase user object */
    user?: {
        email?: string;
        user_metadata?: {
            full_name?: string;
            avatar_url?: string;
            role?: string;
        };
    };
    onLogout: () => void;
    /** Right-side breadcrumbs (optional) */
    breadcrumb?: React.ReactNode;
}

/**
 * Top navigation bar — Flextudy logo, optional breadcrumb, dark mode toggle,
 * user avatar + menu. Fixed at top, z-index 40.
 */
export function TopNav({ user, onLogout, breadcrumb }: TopNavProps) {
    const { colorScheme, toggleColorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";

    const displayName =
        user?.user_metadata?.full_name ?? user?.email ?? "Account";
    const avatarUrl = user?.user_metadata?.avatar_url;
    const initials = displayName.charAt(0).toUpperCase();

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
                backgroundColor: isDark ? "#0F172A" : colors.surfaceCard,
                borderBottom: `1px solid ${isDark ? "#1E3A4F" : colors.border}`,
                flexShrink: 0,
            }}
        >
            {/* Logo */}
            <Group gap={8}>
                {LogoSrc && (
                    <Image
                        src={LogoSrc}
                        alt="Flextudy logo"
                        width={28}
                        height={28}
                        style={{ borderRadius: 6 }}
                    />
                )}
                <Text
                    className={poppins.className}
                    style={{
                        fontSize: 20,
                        fontWeight: 800,
                        color: isDark ? "#E0F2FE" : colors.textPrimary,
                    }}
                >
                    Flex<span style={{ color: colors.primary }}>tudy</span>
                </Text>
                {breadcrumb && (
                    <Group
                        gap={4}
                        ml={8}
                        style={{ color: colors.textMuted, fontSize: 13 }}
                    >
                        <span>/</span>
                        {breadcrumb}
                    </Group>
                )}
            </Group>

            {/* Right controls */}
            <Group gap={8}>
                {/* Dark mode toggle */}
                <Tooltip label={isDark ? "Light mode" : "Dark mode"} withArrow>
                    <ActionIcon
                        variant="subtle"
                        color="gray"
                        size="lg"
                        onClick={() => toggleColorScheme()}
                        aria-label="Toggle color scheme"
                        style={{ borderRadius: "10px" }}
                    >
                        {isDark ? (
                            <IconSun size={18} />
                        ) : (
                            <IconMoon size={18} />
                        )}
                    </ActionIcon>
                </Tooltip>

                {/* User menu */}
                <Menu shadow="md" width={200} radius="md" position="bottom-end">
                    <Menu.Target>
                        <Group
                            gap={8}
                            style={{
                                cursor: "pointer",
                                padding: "6px 12px",
                                borderRadius: "20px",
                                border: `1px solid ${isDark ? "#1E3A4F" : colors.border}`,
                                backgroundColor: isDark
                                    ? "#112233"
                                    : colors.surface,
                                transition: "150ms ease",
                            }}
                        >
                            <Avatar
                                src={avatarUrl}
                                size={26}
                                radius="xl"
                                color="ocean"
                                alt={displayName}
                                styles={{ root: { fontSize: 12 } }}
                            >
                                {initials}
                            </Avatar>
                            <Text
                                size="sm"
                                fw={typography.weights.medium}
                                style={{
                                    color: isDark
                                        ? "#E0F2FE"
                                        : colors.textPrimary,
                                    maxWidth: 120,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                }}
                            >
                                {displayName}
                            </Text>
                            <IconChevronDown
                                size={14}
                                color={colors.textMuted}
                            />
                        </Group>
                    </Menu.Target>

                    <Menu.Dropdown>
                        <Menu.Label>Account</Menu.Label>
                        <Menu.Item
                            leftSection={<IconUser size={14} />}
                            disabled
                        >
                            {user?.email}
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
