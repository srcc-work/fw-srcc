"use client";

import { useEffect, useState } from "react";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { Sun1, MoonStar1 } from "@tailgrids/icons";

/** Two-position light/dark switch (both options visible) instead of a single icon that swaps. */
export default function ThemeToggle() {
    const { colorScheme, setColorScheme } = useColorScheme();
    // The persisted scheme is read synchronously on the client but the server
    // always assumes light, so the first client render is pinned to light until
    // mounted to keep it identical to SSR (avoids a hydration mismatch).
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    const isDark = mounted && colorScheme === "dark";

    const pick = (dark: boolean) => {
        if (dark === isDark) return;
        setColorScheme(dark ? "dark" : "light");
    };

    const base = "flex h-7 w-7 items-center justify-center rounded-md transition-colors";
    return (
        <div role="group" aria-label="Color scheme" className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
            <button
                type="button"
                aria-label="Light mode"
                aria-pressed={!isDark}
                onClick={() => pick(false)}
                className={`${base} ${!isDark ? "bg-[#11224E] text-white" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
            >
                <Sun1 size={16} />
            </button>
            <button
                type="button"
                aria-label="Dark mode"
                aria-pressed={isDark}
                onClick={() => pick(true)}
                className={`${base} ${isDark ? "bg-[#F87B1B] text-white" : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"}`}
            >
                <MoonStar1 size={16} />
            </button>
        </div>
    );
}
