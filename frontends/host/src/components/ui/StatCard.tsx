"use client";

import { Group, Stack, Text, useMantineColorScheme, type GroupProps } from "@mantine/core";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { colors, typography } from "@/theme/tokens";

export interface StatCardProps extends Omit<GroupProps, "children"> {
    label: ReactNode;
    value: string | number;
    hint?: string;
    icon?: ReactNode;
    /** Stagger delay for entrance animation */
    delay?: number;
    /** Small delta badge next to the value, e.g. "+2 today" — omit if there's nothing meaningful to compare against. */
    trend?: { label: string; positive?: boolean };
}

/**
 * Metric / KPI card — label + big number + optional icon.
 * Used on all dashboard pages.
 */
export function StatCard({
    label,
    value,
    hint,
    icon,
    delay = 0,
    trend,
    style,
    ...props
}: StatCardProps) {
    // tokens.ts's `colors` object is a static light-mode palette with a
    // `colors.dark` parallel that nothing was actually reading — StatCard
    // rendered a white card in dark mode regardless of theme. Every other
    // themed surface in this app gets dark mode via CSS vars (globals.css's
    // `.dark` block), but those don't cover `textPrimary`/`primary`, so this
    // resolves per-token against `colors.dark` instead, mirroring how the
    // token file was clearly meant to be consumed.
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const c = {
        surfaceCard: isDark ? colors.dark.surfaceCard : colors.surfaceCard,
        border: isDark ? colors.dark.border : colors.border,
        textMuted: isDark ? colors.dark.textMuted : colors.textMuted,
        textPrimary: isDark ? colors.dark.textPrimary : colors.textPrimary,
        primary: isDark ? colors.dark.primary : colors.primary,
        iconBg: isDark ? "rgba(56, 189, 248, 0.15)" : "#E0F2FE",
    };
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay, duration: 0.3, ease: "easeOut" }}
            whileHover={{ scale: 1.012 }}
            style={{ borderRadius: "14px", width: "100%", height: "116px", ...style } as any}
        >
            <Group
                justify="space-between"
                wrap="nowrap"
                align="center"
                p="20px 24px"
                style={{
                    backgroundColor: c.surfaceCard,
                    border: `1px solid ${c.border}`,
                    borderRadius: "14px",
                    transition:
                        "border-color 150ms ease, box-shadow 150ms ease",
                    cursor: props.onClick ? "pointer" : "default",
                    width: "100%",
                    height: "100%",
                    boxSizing: "border-box",
                }}
                {...props}
            >
                <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
                    <Group gap={6} wrap="nowrap">
                        <Text
                            size="sm"
                            fw={typography.weights.medium}
                            style={{
                                color: c.textMuted,
                                letterSpacing: typography.letterSpacing.ui,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                        >
                            {label}
                        </Text>
                        {trend && (
                            <Text
                                size="xs"
                                fw={700}
                                style={{
                                    color: trend.positive === false
                                        ? "var(--mantine-color-red-6)"
                                        : "var(--mantine-color-teal-6)",
                                    whiteSpace: "nowrap",
                                    flexShrink: 0,
                                }}
                            >
                                {trend.label}
                            </Text>
                        )}
                    </Group>
                    <Text
                        fw={typography.weights.semibold}
                        style={{
                            fontSize: `${typography.scale["2xl"]}px`,
                            color: c.textPrimary,
                            lineHeight: 1.3,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                        }}
                    >
                        {value}
                    </Text>
                    {hint && (
                        <Text
                            size="xs"
                            style={{
                                color: c.textMuted,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                        >
                            {hint}
                        </Text>
                    )}
                </Stack>

                {icon && (
                    <div
                        style={{
                            padding: "12px",
                            backgroundColor: c.iconBg,
                            color: c.primary,
                            borderRadius: "10px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                        }}
                    >
                        {icon}
                    </div>
                )}
            </Group>
        </motion.div>
    );
}
