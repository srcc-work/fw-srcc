import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import TailwindThemeSync from "@/components/TailwindThemeSync";
import { ColorSchemeInitScript } from "@/components/ColorSchemeInitScript";
import { CookiePurgeShim } from "@/components/CookiePurgeShim";
import { mantineTheme } from "@/theme/mantineTheme";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "./globals.css";

const poppins = Poppins({
    subsets: ["latin"],
    weight: ["400", "500", "600"],
    display: "swap",
    variable: "--font-poppins",
});

export const metadata: Metadata = {
    title: { default: "Flextudy | Sign In", template: "Flextudy | %s" },
    description: "Sign in or create your Flextudy account.",
    // Auth-gated internal portal — never meant to show up in search results.
    robots: { index: false, follow: false },
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning className={poppins.variable}>
            <head suppressHydrationWarning>
                <ColorSchemeInitScript />
            </head>
            <body style={{ fontFamily: "Poppins, sans-serif", margin: 0 }}>
                <MantineProvider
                    theme={mantineTheme}
                    defaultColorScheme="light"
                >
                    <CookiePurgeShim />
                    <TailwindThemeSync />
                    <Notifications position="top-right" zIndex={9999} />
                    {children}
                </MantineProvider>
            </body>
        </html>
    );
}
