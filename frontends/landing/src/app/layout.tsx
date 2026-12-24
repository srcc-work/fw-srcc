import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { StructuredData } from "@/components/StructuredData";
import { FacebookPixel } from "@/components/FacebookPixel";
import { SITE_URL } from "@/lib/siteUrl";
import "./globals.css";

// Brand typography per theme/tokens.ts - Roboto everywhere, no separate
// display face.
const roboto = Roboto({
    subsets: ["latin"],
    weight: ["400", "500", "700", "900"],
    display: "swap",
    variable: "--font-roboto",
});

// Placeholder copy - branding/domain not finalized yet, see CLAUDE.md.
const SITE_DESCRIPTION =
    "Commerce coaching for Classes XI and XII: Accounts, Business Studies, Economics and Applied Maths.";

export const metadata: Metadata = {
    // Required for OG/Twitter image + canonical URLs to resolve to absolute
    // URLs - without this Next emits them relative, which crawlers/social
    // scrapers can't reliably resolve.
    metadataBase: new URL(SITE_URL),
    title: { default: "SRCC | Coaching Institute", template: "%s | SRCC" },
    description: SITE_DESCRIPTION,
    keywords: ["coaching institute", "live classes", "batch management", "SRCC"],
    robots: { index: true, follow: true },
    alternates: { canonical: "/" },
    openGraph: {
        type: "website",
        siteName: "SRCC",
        title: "SRCC | Coaching Institute",
        description: SITE_DESCRIPTION,
        url: SITE_URL,
        images: ["/logo.png"],
    },
    twitter: {
        card: "summary",
        title: "SRCC | Coaching Institute",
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
        <html lang="en" suppressHydrationWarning className={roboto.variable}>
            <head suppressHydrationWarning>
                <StructuredData />
            </head>
            <body style={{ fontFamily: "Roboto, sans-serif", margin: 0 }}>
                <FacebookPixel />
                {children}
            </body>
        </html>
    );
}
