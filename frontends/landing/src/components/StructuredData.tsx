import Script from "next/script";

// Placeholder - real domain/socials not decided yet, see CLAUDE.md.
const SITE_URL = "https://www.srcc.example";

// JSON-LD structured data - tells Google what the organization is, its logo,
// and its real related properties (the portal subdomains). This is the
// legitimate lever (alongside clean internal navigation + a sitemap) that
// can influence sitelinks/rich results over time; Google's algorithm still
// decides whether and when to actually show them, it can't be forced.
const ORGANIZATION_JSON_LD = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "SRCC",
    url: SITE_URL,
    logo: `${SITE_URL}/icon-512.png`,
    description: "Coaching institute - live classes, recordings, and batch management.",
    sameAs: [] as string[],
};

const WEBSITE_JSON_LD = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "SRCC",
    url: SITE_URL,
};

// Uses next/script (not a raw <script> in JSX) since React 19 flags a plain
// `<script dangerouslySetInnerHTML={...} />` rendered from a component with
// "Encountered a script tag while rendering React component" in Next 16.2's
// dev overlay. next/script's beforeInteractive strategy still lands the tag
// in the initial server-rendered HTML (what matters for crawlers) without
// going through that warning path.
export function StructuredData() {
    return (
        <>
            <Script
                id="ld-json-organization"
                type="application/ld+json"
                strategy="beforeInteractive"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
            />
            <Script
                id="ld-json-website"
                type="application/ld+json"
                strategy="beforeInteractive"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(WEBSITE_JSON_LD) }}
            />
        </>
    );
}
