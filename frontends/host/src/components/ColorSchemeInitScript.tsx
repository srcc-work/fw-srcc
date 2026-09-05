import Script from "next/script";

// Replaces @mantine/core's <ColorSchemeScript /> with the exact same inline
// script, injected via next/script's beforeInteractive strategy instead of
// rendered as a raw JSX <script> element. ColorSchemeScript itself just
// renders `<script dangerouslySetInnerHTML={...} />` from inside the root
// layout's render tree — that's precisely the pattern React 19 now flags
// with "Encountered a script tag while rendering React component" (the
// script still runs fine during SSR; this is a real, currently-unresolved
// Mantine/React 19 compatibility gap, not a functional bug, but it surfaces
// as a red error in Next.js 16.2's dev overlay and terminal on every page).
// next/script's beforeInteractive strategy is Next's own blessed mechanism
// for a script that must run before hydration — it bypasses React's generic
// element rendering entirely, so the warning never fires, while preserving
// the same "set data-mantine-color-scheme before paint" behavior that
// prevents a flash of the wrong theme.
const COLOR_SCHEME_SCRIPT = `try {
  var _colorScheme = window.localStorage.getItem("mantine-color-scheme-value");
  var colorScheme = _colorScheme === "light" || _colorScheme === "dark" || _colorScheme === "auto" ? _colorScheme : "light";
  var computedColorScheme = colorScheme !== "auto" ? colorScheme : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.setAttribute("data-mantine-color-scheme", computedColorScheme);
} catch (e) {}`;

export function ColorSchemeInitScript() {
    return (
        <Script
            id="mantine-color-scheme-init"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_SCRIPT }}
        />
    );
}
