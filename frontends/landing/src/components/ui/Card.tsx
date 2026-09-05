"use client";

import { Paper, type PaperProps } from "@mantine/core";
import { motion } from "motion/react";
import { forwardRef, type ReactNode, useEffect, useState } from "react";
import { colors } from "@/theme/tokens";

export interface CardProps extends PaperProps {
    children: ReactNode;
    /** Enable scale + border accent on hover */
    interactive?: boolean;
}

// Mirrors TailwindThemeSync's own mechanism (the .dark class on <html>,
// reliably in sync across every page on this site) instead of
// useMantineColorScheme() — that hook was confirmed returning a stale
// "light" value specifically on statically-generated pages (about/contact),
// baking a permanent #FFFFFF background into the inline style even though
// the root <html> already correctly had data-mantine-color-scheme="dark".
// Reading the DOM class directly has no such timing dependency.
function useIsDarkMode(): boolean {
    const [isDark, setIsDark] = useState(false);
    useEffect(() => {
        const check = () => setIsDark(document.documentElement.classList.contains("dark"));
        check();
        const observer = new MutationObserver(check);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        return () => observer.disconnect();
    }, []);
    return isDark;
}

/**
 * Standard platform card.
 * White bg, Sky-200 border, radius-lg, 20×24px padding, subtle hover.
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
    ({ children, interactive = false, style, ...props }, ref) => {
        const isDark = useIsDarkMode();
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
                        "border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease",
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
