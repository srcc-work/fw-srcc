"use client";

import { Badge as MantineBadge, type BadgeProps } from "@mantine/core";
import { forwardRef } from "react";

export interface UiBadgeProps extends BadgeProps {
    children: React.ReactNode;
}

/**
 * Thin Mantine Badge wrapper — Ocean Depth tokens applied by theme.
 */
export const Badge = forwardRef<HTMLDivElement, UiBadgeProps>(
    ({ children, variant = "light", ...props }, ref) => (
        <MantineBadge ref={ref} variant={variant} {...props}>
            {children}
        </MantineBadge>
    ),
);
Badge.displayName = "Badge";
