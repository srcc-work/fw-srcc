"use client";

import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import type { ReactNode } from "react";
import { colors, typography } from "@/theme/tokens";

export interface StatCardProps {
    label: string;
    value: string | number;
    hint?: string;
    /** Small muted glyph next to the label (no tile, no fill). */
    icon?: ReactNode;
    /** Kept for call-site compatibility - the strip is static, no entrance animation. */
    delay?: number;
    /** Small delta next to the value, e.g. "+2 today" - omit if there's nothing meaningful to compare against. */
    trend?: { label: string; positive?: boolean };
    className?: string;
}

/**
 * One cell of a `StatStrip` - label over a large figure, optional hint.
 * Deliberately not a card: the strip owns the border and the hairline
 * dividers, so a row of metrics reads as a single summary band rather
 * than a grid of boxed tiles.
 */
export function StatCard({ label, value, hint, icon, trend, className = "" }: StatCardProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <div className={`min-w-0 px-5 py-4 flex flex-col gap-1 ${className}`} style={{ backgroundColor: c.surfaceCard }}>
            <div className="flex items-center gap-1.5 min-w-0" style={{ color: c.textMuted }}>
                {icon && <span className="shrink-0 flex items-center opacity-80 [&>svg]:size-4">{icon}</span>}
                <span className="text-xs font-medium uppercase tracking-wide truncate">{label}</span>
            </div>
            <div className="flex items-baseline gap-2 min-w-0">
                <span
                    className="truncate tabular-nums"
                    style={{ fontSize: `${typography.scale["2xl"]}px`, fontWeight: typography.weights.semibold, color: c.textPrimary, lineHeight: 1.2 }}
                >
                    {value}
                </span>
                {trend && (
                    <span className="text-xs font-bold shrink-0" style={{ color: trend.positive === false ? "#dc2626" : "#059669" }}>
                        {trend.label}
                    </span>
                )}
            </div>
            {hint && (
                <span className="text-xs truncate" style={{ color: c.textMuted }}>
                    {hint}
                </span>
            )}
        </div>
    );
}

/**
 * Single bordered summary band holding N `StatCard` cells. Cells reflow
 * with `auto-fit`; 1px gaps over a border-colored backing draw the dividers
 * at any wrap point, so no per-breakpoint border juggling.
 */
export function StatStrip({ children, minCell = 190, className = "" }: { children: ReactNode; minCell?: number; className?: string }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <div
            className={`grid gap-px rounded-2xl overflow-hidden ${className}`}
            style={{
                gridTemplateColumns: `repeat(auto-fit, minmax(${minCell}px, 1fr))`,
                backgroundColor: c.border,
                border: `1px solid ${c.border}`,
            }}
        >
            {children}
        </div>
    );
}
