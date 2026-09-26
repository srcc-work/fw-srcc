"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type ColorScheme = "light" | "dark";

const STORAGE_KEY = "color-scheme";

interface ColorSchemeContextValue {
    colorScheme: ColorScheme;
    setColorScheme: (value: ColorScheme) => void;
    toggleColorScheme: () => void;
}

const ColorSchemeContext = createContext<ColorSchemeContextValue | null>(null);

export function ColorSchemeProvider({ children }: { children: React.ReactNode }) {
    const [colorScheme, setColorSchemeState] = useState<ColorScheme>("light");

    // The beforeInteractive init script (see ColorSchemeInitScript) already
    // applied the right `.dark` class before paint - this just brings React
    // state in sync with what's actually on the page post-hydration.
    useEffect(() => {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "light" || stored === "dark") {
            setColorSchemeState(stored);
            document.documentElement.classList.toggle("dark", stored === "dark");
        }
    }, []);

    const setColorScheme = (value: ColorScheme) => {
        setColorSchemeState(value);
        window.localStorage.setItem(STORAGE_KEY, value);
        document.documentElement.classList.toggle("dark", value === "dark");
    };

    const toggleColorScheme = () => setColorScheme(colorScheme === "dark" ? "light" : "dark");

    return (
        <ColorSchemeContext.Provider value={{ colorScheme, setColorScheme, toggleColorScheme }}>
            {children}
        </ColorSchemeContext.Provider>
    );
}

export function useColorScheme() {
    const ctx = useContext(ColorSchemeContext);
    if (!ctx) throw new Error("useColorScheme must be used within ColorSchemeProvider");
    return ctx;
}

/** Pins a subtree to one scheme regardless of the user's toggle: the Tailwind
 * dark variant (via the .dark class) and useColorScheme() consumers inside it.
 * Used by the live classroom, a fixed navy console in every theme. */
export function ForcedColorScheme({ scheme, children }: { scheme: ColorScheme; children: React.ReactNode }) {
    const parent = useColorScheme();
    const value: ColorSchemeContextValue = { ...parent, colorScheme: scheme };
    return (
        <ColorSchemeContext.Provider value={value}>
            <div className={scheme === "dark" ? "dark contents" : "contents"}>{children}</div>
        </ColorSchemeContext.Provider>
    );
}
