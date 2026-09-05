import Script from "next/script";

const SITE_URL = "https://www.flextudy.in";

// JSON-LD structured data — tells Google what the organization is, its logo,
// and its real related properties (the portal subdomains). This is the
// legitimate lever (alongside clean internal navigation + a sitemap) that
// can influence sitelinks/rich results over time; Google's algorithm still
// decides whether and when to actually show them, it can't be forced.
const ORGANIZATION_JSON_LD = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Flextudy",
    url: SITE_URL,
    logo: `${SITE_URL}/icon-512.png`,
    description: "Live 1:1 and group online tutoring with real teachers.",
    sameAs: [
        "https://auth.flextudy.in",
        "https://learn.flextudy.in",
        "https://host.flextudy.in",
        "https://parents.flextudy.in",
        "https://www.linkedin.com/company/flextudy-pvt-ltd/",
        "https://www.youtube.com/@Flextudy",
        "https://www.facebook.com/people/Flextudy-Private-Limited/61592190566493/",
        "https://www.instagram.com/flextudy.in",
        "https://x.com/tweetflextudy",
    ],
};

const WEBSITE_JSON_LD = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Flextudy",
    url: SITE_URL,
};

// Uses next/script (not a raw <script> in JSX) for the same reason
// ColorSchemeInitScript.tsx does — React 19 flags a plain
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
