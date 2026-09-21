"use client";

import { type ReactNode } from "react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";

export interface TimelineItemDef {
    id: string;
    /** Small label above the content, e.g. a time or date ("9:00 AM"). */
    time?: ReactNode;
    content: ReactNode;
    /** Dot color as a literal hex value (e.g. "#11224E"). Defaults to primary. */
    dotColor?: string;
    /** Marks this item as the current moment - solid ring instead of a filled dot, no animation. */
    isNow?: boolean;
}

export interface TimelineProps {
    items: TimelineItemDef[];
    emptyMessage?: string;
}

/**
 * Vertical event timeline - a dot-and-connector track with a content slot per
 * item. Built bespoke (no Mantine equivalent) for schedule/agenda and
 * chronological-log views (class schedules, audit logs). Static only: no
 * looping/pulsing "now" indicator, per design.md's motion rules - the current
 * item is distinguished by a ring, not animation.
 */
export function Timeline({ items, emptyMessage = "Nothing scheduled." }: TimelineProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    if (items.length === 0) {
        return (
            <p className="text-sm text-center py-8" style={{ color: c.textMuted }}>
                {emptyMessage}
            </p>
        );
    }

    return (
        <div style={{ position: "relative" }}>
            {items.map((item, i) => {
                const isLast = i === items.length - 1;
                const dotColorValue = item.isNow ? c.primary : item.dotColor || c.primary;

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
                                <p className="text-xs font-semibold mb-1" style={{ color: c.textMuted }}>
                                    {item.time}
                                </p>
                            )}
                            {item.content}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
