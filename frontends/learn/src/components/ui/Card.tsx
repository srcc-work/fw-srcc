"use client";

import { Paper, useMantineColorScheme, type PaperProps } from "@mantine/core";
import { motion } from "motion/react";
import { forwardRef, type ReactNode } from "react";
import { colors } from "@/theme/tokens";

export interface CardProps extends PaperProps {
    children: ReactNode;
    /** Enable scale + border accent on hover */
    interactive?: boolean;
}

/**
 * Standard platform card.
 * White bg, Sky-200 border, radius-lg, 20×24px padding, subtle hover.
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
    ({ children, interactive = false, style, ...props }, ref) => {
        // `colors.*` is a static light-mode palette with a `colors.dark`
        // parallel — reading it directly (as this did before) rendered a
        // white card with a light border in dark mode regardless of theme.
        const { colorScheme } = useMantineColorScheme();
        const isDark = colorScheme === "dark";
        const base = (
            <Paper
                ref={ref}
                p="20px 24px"
                radius="lg"
                withBorder
                style={{
                    backgroundColor: isDark ? colors.dark.surfaceCard : colors.surfaceCard,
                    borderColor: isDark ? colors.dark.border : colors.border,
                    transition:
                        "border-color 150ms ease, box-shadow 150ms ease",
                    ...style,
                }}
                {...props}
            >
                {children}
            </Paper>
        );

        if (!interactive) return base;

        return (
            <motion.div
                whileHover={{ scale: 1.012 }}
                transition={{ duration: 0.15 }}
                // height: 100% matters here, not just cosmetic — a plain block
                // div shrink-wraps to its content by default, so without this
                // the Paper's own height: 100% (passed via `style` above) had
                // nothing to resolve against and every "interactive" Card
                // ended up exactly as tall as its own text, ignoring the
                // stretched row height its grid-item parent actually had.
                // That's why cards with a 2-line title were visibly taller
                // than their 1-line neighbors in the same row.
                style={{ borderRadius: "14px", height: "100%" }}
            >
                {base}
            </motion.div>
        );
    },
);
Card.displayName = "Card";
