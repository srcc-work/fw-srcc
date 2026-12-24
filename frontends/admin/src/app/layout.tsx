import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { ColorSchemeProvider } from "@/theme/ColorSchemeProvider";
import "./globals.css";

// SRCC brand font is Roboto (src/theme/tokens.ts) - matches the fix already
// applied to `landing`/`login`, see CLAUDE.md.
const roboto = Roboto({
    subsets: ["latin"],
    weight: ["400", "500", "700"],
    display: "swap",
    variable: "--font-roboto",
});

export const metadata: Metadata = {
    title: { default: "SRCC | Admin", template: "SRCC | %s" },
    description: "Admin portal - manage subjects, teachers, and students.",
    // Auth-gated internal portal - never meant to show up in search results.
    robots: { index: false, follow: false },
};

import { ColorSchemeInitScript } from "@/components/ColorSchemeInitScript";
import { SWRConfig } from "swr";
import { ToastProvider } from "@/lib/toast";

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning className={roboto.variable}>
            <head suppressHydrationWarning>
                <ColorSchemeInitScript />
            </head>
            <body style={{ fontFamily: "Roboto, sans-serif", margin: 0 }}>
                <ColorSchemeProvider>
                    <SWRConfig
                        value={{
                            revalidateOnFocus: false,
                            revalidateIfStale: false,
                            revalidateOnReconnect: false,
                            dedupingInterval: 60000,
                        }}
                    >
                        <ToastProvider>{children}</ToastProvider>
                    </SWRConfig>
                </ColorSchemeProvider>
            </body>
        </html>
    );
}
