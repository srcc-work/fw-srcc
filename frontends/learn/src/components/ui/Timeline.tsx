"use client";

import { Box, Text, useMantineColorScheme, type MantineColor } from "@mantine/core";
import { type ReactNode } from "react";
import { colors } from "@/theme/tokens";

export interface TimelineItemDef {
    id: string;
    /** Small label above the content, e.g. a time or date ("9:00 AM"). */
    time?: ReactNode;
    content: ReactNode;
    /** Dot color — a Mantine color name (e.g. "ocean", "coral", "gray"). Defaults to primary. */
    dotColor?: MantineColor;
    /** Marks this item as the current moment — solid ring instead of a filled dot, no animation. */
    isNow?: boolean;
}

export interface TimelineProps {
    items: TimelineItemDef[];
    emptyMessage?: string;
}

/**
 * Vertical event timeline — a dot-and-connector track with a content slot per
 * item. Built bespoke (no Mantine equivalent) for schedule/agenda and
 * chronological-log views (class schedules, audit logs). Static only: no
 * looping/pulsing "now" indicator, per design.md's motion rules — the current
 * item is distinguished by a ring, not animation.
 */
export function Timeline({ items, emptyMessage = "Nothing scheduled." }: TimelineProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const c = isDark ? colors.dark : colors;

    if (items.length === 0) {
        return (
            <Text size="sm" c="dimmed" ta="center" py="xl">
                {emptyMessage}
            </Text>
        );
    }

    return (
        <Box style={{ position: "relative" }}>
            {items.map((item, i) => {
                const isLast = i === items.length - 1;
                const dotColorValue = item.isNow
                    ? c.primary
                    : item.dotColor
                      ? `var(--mantine-color-${item.dotColor}-6)`
                      : c.primary;

                return (
                    <div key={item.id} style={{ display: "flex", gap: 16 }}>
                        {/* Dot + connector column */}
                        <div
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                width: 12,
                                flexShrink: 0,
                            }}
                        >
                            <div
                                style={{
                                    width: item.isNow ? 12 : 10,
                                    height: item.isNow ? 12 : 10,
                                    borderRadius: "50%",
                                    marginTop: 4,
                                    flexShrink: 0,
                                    backgroundColor: item.isNow ? "transparent" : dotColorValue,
                                    border: item.isNow ? `2px solid ${dotColorValue}` : "none",
                                    boxSizing: "border-box",
                                }}
                            />
                            {!isLast && (
                                <div
                                    style={{
                                        width: 2,
                                        flex: 1,
                                        marginTop: 4,
                                        backgroundColor: c.border,
                                    }}
                                />
                            )}
                        </div>

                        {/* Content column */}
                        <div style={{ flex: 1, minWidth: 0, paddingBottom: isLast ? 0 : 20 }}>
                            {item.time && (
                                <Text size="xs" fw={600} c="dimmed" mb={4}>
                                    {item.time}
                                </Text>
                            )}
                            {item.content}
                        </div>
                    </div>
                );
            })}
        </Box>
    );
}
