"use client";

import { Stack, Text, useMantineColorScheme, type StackProps } from "@mantine/core";
import type { ReactNode } from "react";
import { colors, typography } from "@/theme/tokens";

export interface EmptyStateProps extends Omit<StackProps, "children"> {
    icon: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
}

/**
 * Empty state placeholder — icon + title + optional description + optional CTA.
 * Used on all list/grid pages when data is absent.
 */
export function EmptyState({
    icon,
    title,
    description,
    action,
    ...props
}: EmptyStateProps) {
    // `colors.*` is a static light-mode palette with a `colors.dark`
    // parallel — reading it directly (as this did before) rendered a
    // light-mode-colored border/background/text regardless of theme.
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const c = isDark ? colors.dark : colors;
    return (
        <Stack
            align="center"
            justify="center"
            gap="md"
            py={48}
            style={{
                position: "relative",
                overflow: "hidden",
                border: `2px dashed ${c.border}`,
                borderRadius: "14px",
                backgroundColor: c.surface,
                textAlign: "center",
            }}
            {...props}
        >
            {/* Faint Stitch-generated line-art watermark — a light backdrop
                for this large empty-state panel, not a standalone graphic. */}
            <div
                aria-hidden
                style={{
                    position: "absolute",
                    inset: 0,
                    backgroundImage: "url(/illustrations/empty-state-art.jpg)",
                    backgroundSize: "280px",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                    opacity: isDark ? 0.05 : 0.06,
                    pointerEvents: "none",
                }}
            />
            <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--mantine-spacing-md)" }}>
                <div style={{ color: c.textMuted, opacity: 0.5 }}>{icon}</div>
                <Stack gap={4} align="center">
                    <Text
                        fw={typography.weights.semibold}
                        style={{ color: c.textPrimary }}
                    >
                        {title}
                    </Text>
                    {description && (
                        <Text
                            size="sm"
                            style={{ color: c.textMuted, maxWidth: 360 }}
                        >
                            {description}
                        </Text>
                    )}
                </Stack>
                {action}
            </div>
        </Stack>
    );
}
