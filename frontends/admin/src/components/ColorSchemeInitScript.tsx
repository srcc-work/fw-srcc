import Script from "next/script";

// Sets the `dark` class on <html> before hydration/paint, reading the same
// localStorage key ColorSchemeProvider writes to. next/script's
// beforeInteractive strategy is used (rather than a raw JSX <script>) so it
// bypasses React's element rendering entirely and runs before first paint,
// preventing a flash of the wrong theme.
const COLOR_SCHEME_SCRIPT = `try {
  var stored = window.localStorage.getItem("color-scheme");
  var isDark = stored === "dark";
  if (isDark) document.documentElement.classList.add("dark");
} catch (e) {}`;

export function ColorSchemeInitScript() {
    return (
        <Script
            id="color-scheme-init"
            strategy="beforeInteractive"
            dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_SCRIPT }}
        />
    );
}
