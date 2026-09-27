import type { MetadataRoute } from "next";
import { fetchBlogPosts } from "@/lib/siteContent";

const SITE_URL = "https://www.srcc.example";

const STATIC_ROUTES: Array<[string, number]> = [
    ["/", 1],
    ["/about", 0.8],
    ["/courses", 0.9],
    ["/team", 0.7],
    ["/results", 0.7],
    ["/gallery", 0.5],
    ["/blog", 0.6],
    ["/contact", 0.7],
    ["/register", 0.8],
    ["/apply-to-teach", 0.5],
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const now = new Date();
    const posts = (await fetchBlogPosts()) ?? [];
    return [
        ...STATIC_ROUTES.map(([path, priority]) => ({ url: `${SITE_URL}${path}`, lastModified: now, changeFrequency: "weekly" as const, priority })),
        ...posts.map((p) => ({ url: `${SITE_URL}/blog/${p.slug}`, lastModified: new Date(p.publishedAt), changeFrequency: "monthly" as const, priority: 0.5 })),
    ];
}
