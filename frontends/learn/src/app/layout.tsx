import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { ColorSchemeInitScript } from "@/components/ColorSchemeInitScript";
import { FacebookPixel } from "@/components/FacebookPixel";
import { mantineTheme } from "@/theme/mantineTheme";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/charts/styles.css";
import "@mantine/dates/styles.css";
import "./globals.css";

const poppins = Poppins({
    subsets: ["latin"],
    weight: ["400", "500", "600"],
    display: "swap",
    variable: "--font-poppins",
});

export const metadata: Metadata = {
    title: { default: "Flextudy | Student", template: "Flextudy | %s" },
    description:
        "Access your courses, live classes, and exercises on Flextudy.",
    // Auth-gated internal portal — never meant to show up in search results.
    robots: { index: false, follow: false },
};

import TailwindThemeSync from "@/components/TailwindThemeSync";
import MaintenanceGate from "@/components/MaintenanceGate";
import { SWRConfig } from "swr";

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
                <FacebookPixel />
                <MantineProvider
                    theme={mantineTheme}
                    defaultColorScheme="light"
                >
                    <TailwindThemeSync />
                    <Notifications position="top-right" zIndex={9999} className="!mt-[72px]" />
                    <SWRConfig
                        value={{
                            revalidateOnFocus: false,
                            revalidateIfStale: false,
                            revalidateOnReconnect: false,
                            dedupingInterval: 60000,
                        }}
                    >
                        <MaintenanceGate>{children}</MaintenanceGate>
                    </SWRConfig>
                </MantineProvider>
            </body>
        </html>
    );
}
