"use client";

/**
 * ThemeProvider — next-themes has been replaced by Mantine's built-in
 * color scheme management. This file is kept as a pass-through wrapper
 * for any legacy imports that still reference it.
 *
 * Mantine's MantineProvider (in layout.tsx) handles all theme state.
 * Moon Design CSS imports have been removed.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
