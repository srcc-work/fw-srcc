import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { ColorSchemeInitScript } from "@/components/ColorSchemeInitScript";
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
    title: { default: "SRCC | Teacher", template: "SRCC | %s" },
    description:
        "Manage your live classes, students, and earnings on SRCC.",
    // Auth-gated internal portal - never meant to show up in search results.
    robots: { index: false, follow: false },
};

import MaintenanceGate from "@/components/MaintenanceGate";
import { SWRConfig } from "swr";
import { ToastProvider } from "@/lib/toast";
import { ConfirmProvider } from "@/components/ui/ConfirmProvider";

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
                            // LiveSync decides when open screens refresh, so that a
                            // refresh never lands on a half-filled form.
                            revalidateOnFocus: false,
                            revalidateOnReconnect: false,
                            revalidateIfStale: true,
                            dedupingInterval: 5000,
                        }}
                    >
                        <ToastProvider>
                            <ConfirmProvider><MaintenanceGate>{children}</MaintenanceGate></ConfirmProvider>
                        </ToastProvider>
                    </SWRConfig>
                </ColorSchemeProvider>
            </body>
        </html>
    );
}
