"use client";

import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { colors, typography } from "@/theme/tokens";

export interface StatCardProps {
    label: ReactNode;
    value: string | number;
    hint?: string;
    icon?: ReactNode;
    /** Stagger delay for entrance animation */
    delay?: number;
    /** Small delta badge next to the value, e.g. "+2 today" - omit if there's nothing meaningful to compare against. */
    trend?: { label: string; positive?: boolean };
    className?: string;
    onClick?: () => void;
}

/**
 * Metric / KPI card - label + big number + optional icon.
 * Used on all dashboard pages.
 */
export function StatCard({ label, value, hint, icon, delay = 0, trend, className = "", onClick }: StatCardProps) {
    // tokens.ts's `colors` object is a static light-mode palette with a
    // `colors.dark` parallel - resolve per-token against `colors.dark` in
    // dark mode rather than reading `colors.*` directly everywhere.
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const c = {
        surfaceCard: isDark ? colors.dark.surfaceCard : colors.surfaceCard,
        border: isDark ? colors.dark.border : colors.border,
        textMuted: isDark ? colors.dark.textMuted : colors.textMuted,
        textPrimary: isDark ? colors.dark.textPrimary : colors.textPrimary,
        primary: isDark ? colors.dark.primary : colors.primary,
        // Solid saturated tile + white icon, never a light tint behind a
        // matching-hue icon (locked 2026-09-11 "no duotone" rule) - navy is
        // the default brand icon-tile color everywhere this card is used.
        iconBg: colors.primary,
    };
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay, duration: 0.3, ease: "easeOut" }}
            whileHover={{ scale: 1.012 }}
            className={`rounded-[14px] w-full h-[116px] ${className}`}
        >
            <div
                onClick={onClick}
                className={`flex items-center justify-between gap-3 w-full h-full box-border px-6 py-5 rounded-[14px] transition-[border-color,box-shadow] duration-150 ${onClick ? "cursor-pointer" : ""}`}
                style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}
            >
                <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <span
                            className="text-sm font-medium truncate"
                            style={{ color: c.textMuted, letterSpacing: typography.letterSpacing.ui }}
                        >
                            {label}
                        </span>
                        {trend && (
                            <span
                                className="text-xs font-bold shrink-0"
                                style={{ color: trend.positive === false ? "#dc2626" : "#059669" }}
                            >
                                {trend.label}
                            </span>
                        )}
                    </div>
                    <span
                        className="truncate"
                        style={{ fontSize: `${typography.scale["2xl"]}px`, fontWeight: typography.weights.semibold, color: c.textPrimary, lineHeight: 1.3 }}
                    >
                        {value}
                    </span>
                    {hint && (
                        <span className="text-xs truncate" style={{ color: c.textMuted }}>
                            {hint}
                        </span>
                    )}
                </div>

                {icon && (
                    <div
                        className="shrink-0 flex items-center justify-center rounded-[10px] p-3"
                        style={{ backgroundColor: c.iconBg, color: "#FFFFFF" }}
                    >
                        {icon}
                    </div>
                )}
            </div>
        </motion.div>
    );
}
