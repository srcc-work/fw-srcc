import type { Metadata } from "next";
import { Poppins, Manrope } from "next/font/google";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import TailwindThemeSync from "@/components/TailwindThemeSync";
import { ColorSchemeInitScript } from "@/components/ColorSchemeInitScript";
import { StructuredData } from "@/components/StructuredData";
import { FacebookPixel } from "@/components/FacebookPixel";
import MaintenanceGate from "@/components/MaintenanceGate";
import { mantineTheme } from "@/theme/mantineTheme";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@mantine/carousel/styles.css";
import "./globals.css";

const poppins = Poppins({
    subsets: ["latin"],
    weight: ["400", "500", "600"],
    display: "swap",
    variable: "--font-poppins",
});

// Display face for landing's hero/section headlines only — everything else
// (H2 down, and every other app) stays Poppins. See design.md.
const manrope = Manrope({
    subsets: ["latin"],
    weight: ["700", "800"],
    display: "swap",
    variable: "--font-manrope",
});

const SITE_DESCRIPTION =
    "Book a free live demo class with a real teacher - solo, duo, or squad batches. Live 1:1 and group online tutoring across all subjects and grades.";

const SITE_URL = "https://www.flextudy.in";

export const metadata: Metadata = {
    // Required for OG/Twitter image + canonical URLs to resolve to absolute
    // URLs — without this Next emits them relative, which crawlers/social
    // scrapers can't reliably resolve.
    metadataBase: new URL(SITE_URL),
    title: { default: "Flextudy | Live Online Tutoring", template: "%s | Flextudy" },
    description: SITE_DESCRIPTION,
    keywords: [
        "online tutoring",
        "live classes",
        "home tutor online",
        "1:1 tutoring",
        "group tutoring",
        "demo class",
        "Flextudy",
    ],
    robots: { index: true, follow: true },
    alternates: { canonical: "/" },
    openGraph: {
        type: "website",
        siteName: "Flextudy",
        title: "Flextudy | Live Online Tutoring",
        description: SITE_DESCRIPTION,
        url: SITE_URL,
        images: ["/logo.png"],
    },
    twitter: {
        card: "summary",
        site: "@tweetflextudy",
        title: "Flextudy | Live Online Tutoring",
        description: SITE_DESCRIPTION,
        images: ["/logo.png"],
    },
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning className={`${poppins.variable} ${manrope.variable}`}>
            <head suppressHydrationWarning>
                <ColorSchemeInitScript />
                <StructuredData />
            </head>
            <body style={{ fontFamily: "Poppins, sans-serif", margin: 0 }}>
                <FacebookPixel />
                <MantineProvider
                    theme={mantineTheme}
                    defaultColorScheme="light"
                >
                    <TailwindThemeSync />
                    <Notifications position="top-right" zIndex={9999} />
                    <MaintenanceGate>{children}</MaintenanceGate>
                </MantineProvider>
            </body>
        </html>
    );
}
