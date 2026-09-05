"use client";

import {
    Group,
    Stack,
    Text,
    Title,
    Breadcrumbs,
    Anchor,
    useMantineColorScheme,
    type StackProps,
} from "@mantine/core";
import type { ReactNode } from "react";
import { colors, typography } from "@/theme/tokens";

export interface PageHeaderProps extends Omit<StackProps, "children"> {
    title: string;
    description?: string;
    breadcrumbs?: Array<{ label: string; href?: string; onClick?: () => void }>;
    action?: ReactNode;
}

/**
 * Standard page header — title + optional description + breadcrumb + action slot.
 * Placed at the top of every page's main content area.
 */
export function PageHeader({
    title,
    description,
    breadcrumbs,
    action,
    ...props
}: PageHeaderProps) {
    // `colors.*` is a static light-mode palette with a `colors.dark`
    // parallel — reading it directly (as this did before) rendered
    // light-mode text/link colors regardless of theme.
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <Stack gap={4} mb="lg" {...props}>
            {breadcrumbs && breadcrumbs.length > 0 && (
                <Breadcrumbs
                    separator="/"
                    styles={{
                        separator: {
                            color: c.textMuted,
                            fontSize: "12px",
                        },
                    }}
                >
                    {breadcrumbs.map((crumb, i) => {
                        const isLast = i === breadcrumbs.length - 1;
                        if (isLast) {
                            return (
                                <Text
                                    key={i}
                                    size="xs"
                                    c={c.textMuted}
                                    fw={typography.weights.medium}
                                >
                                    {crumb.label}
                                </Text>
                            );
                        }
                        return (
                            <Anchor
                                key={i}
                                size="xs"
                                c={c.primary}
                                fw={typography.weights.medium}
                                onClick={crumb.onClick}
                                href={crumb.href ?? "#"}
                                style={{ textDecoration: "none" }}
                            >
                                {crumb.label}
                            </Anchor>
                        );
                    })}
                </Breadcrumbs>
            )}

            <Group justify="space-between" align="flex-start" wrap="nowrap">
                <Stack gap={4}>
                    <Title
                        order={1}
                        style={{
                            fontSize: `${typography.scale["3xl"]}px`,
                            color: c.textPrimary,
                        }}
                    >
                        {title}
                    </Title>
                    {description && (
                        <Text
                            size="sm"
                            style={{
                                color: c.textMuted,
                                lineHeight: typography.lineHeight.body,
                            }}
                        >
                            {description}
                        </Text>
                    )}
                </Stack>
                {action && <div style={{ flexShrink: 0 }}>{action}</div>}
            </Group>
        </Stack>
    );
}
