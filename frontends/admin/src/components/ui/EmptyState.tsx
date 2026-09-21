"use client";

import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import type { ReactNode } from "react";
import { colors } from "@/theme/tokens";

export interface EmptyStateProps {
    icon: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
    className?: string;
}

/**
 * Empty state placeholder - icon + title + optional description + optional CTA.
 * Used on all list/grid pages when data is absent.
 */
export function EmptyState({ icon, title, description, action, className = "" }: EmptyStateProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const c = isDark ? colors.dark : colors;
    return (
        <div
            className={`relative overflow-hidden flex flex-col items-center justify-center gap-4 py-12 text-center rounded-[14px] ${className}`}
            style={{ border: `2px dashed ${c.border}`, backgroundColor: c.surface }}
        >
            {/* Faint Stitch-generated line-art watermark - a light backdrop
                for this large empty-state panel, not a standalone graphic. */}
            <div
                aria-hidden
                className="absolute inset-0 pointer-events-none"
                style={{
                    backgroundImage: "url(/illustrations/empty-state-art.jpg)",
                    backgroundSize: "280px",
                    backgroundPosition: "center",
                    backgroundRepeat: "no-repeat",
                    opacity: isDark ? 0.05 : 0.06,
                }}
            />
            <div className="relative flex flex-col items-center gap-3">
                <div style={{ color: c.textMuted, opacity: 0.5 }}>{icon}</div>
                <div className="flex flex-col items-center gap-1">
                    <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>{title}</p>
                    {description && (
                        <p className="text-sm" style={{ color: c.textMuted, maxWidth: 360 }}>{description}</p>
                    )}
                </div>
                {action}
            </div>
        </div>
    );
}
