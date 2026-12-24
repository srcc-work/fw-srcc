import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

// Search engines and AI assistants may read every public page. /verify holds
// certificate lookups for named students, so it stays out of all indexes.
export default function robots(): MetadataRoute.Robots {
    return { rules: { userAgent: "*", allow: "/", disallow: "/verify" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
