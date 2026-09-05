"use client";

import { useEffect, useState } from "react";
import { ActionIcon, Tooltip } from "@mantine/core";
import { useMantineColorScheme } from "@mantine/core";
import { IconSun, IconMoon } from "@tabler/icons-react";

/**
 * Standalone dark/light mode toggle button.
 * Uses Mantine's built-in color scheme management.
 */
export default function ThemeToggle() {
    const { colorScheme, toggleColorScheme } = useMantineColorScheme();
    // Mantine reads the persisted scheme from localStorage synchronously on
    // the client (to avoid a flash of the wrong theme), but the server has no
    // access to it and always assumes the light default — so the very first
    // client render can genuinely differ from what was server-rendered,
    // which React flags as a hydration mismatch for anything (like this
    // icon) that varies by scheme. Rendering the light-mode icon until
    // mounted keeps the first client render identical to SSR; the swap to
    // the real icon happens in a normal post-hydration update instead.
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const isDark = mounted && colorScheme === "dark";

    return (
        <Tooltip
            label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            withArrow
        >
            <ActionIcon
                variant="subtle"
                color="gray"
                size="lg"
                onClick={() => toggleColorScheme()}
                aria-label="Toggle color scheme"
                style={{ borderRadius: 10 }}
            >
                {isDark ? <IconSun size={18} /> : <IconMoon size={18} />}
            </ActionIcon>
        </Tooltip>
    );
}
