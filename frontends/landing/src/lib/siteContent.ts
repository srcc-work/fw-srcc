import { DEFAULT_SEO, readConfig } from "@/lib/pageConfig";

export interface TestimonialRow {
    id: string;
    quote: string;
    name: string;
    role: string;
    rating: number;
    sortOrder: number;
    isVisible: boolean;
}

export interface TeamMemberRow {
    id: string;
    name: string;
    role: string;
    bio: string | null;
    imageUrl: string | null;
    sortOrder: number;
    isVisible: boolean;
}

export interface SocialLinkRow {
    id: string;
    platform: string;
    label: string;
    href: string;
    sortOrder: number;
    isVisible: boolean;
}

export interface AboutValueRow {
    id: string;
    icon: string;
    title: string;
    description: string;
    sortOrder: number;
    isVisible: boolean;
}

export interface AboutCommitmentRow {
    id: string;
    text: string;
    sortOrder: number;
    isVisible: boolean;
}

export interface FaqRow {
    id: string;
    question: string;
    answer: string;
    category: string | null;
    sortOrder: number;
    isVisible: boolean;
}

export interface ResultRow {
    id: string;
    studentName: string;
    exam: string;
    score: string;
    rankLabel: string | null;
    year: string;
    imageUrl: string | null;
    quote: string | null;
    sortOrder: number;
}

export interface GalleryRow {
    id: string;
    imageUrl: string;
    caption: string | null;
    category: string | null;
    sortOrder: number;
}

export interface BlogPostSummary {
    id: string;
    slug: string;
    title: string;
    coverUrl: string | null;
    excerpt: string | null;
    publishedAt: string;
}

export interface BlogPost extends BlogPostSummary {
    body: string;
}

export interface CatalogueItem {
    id: string;
    name: string;
    grade: string;
    subjects: string[];
    fee: number;
    description: string | null;
    startDate: string | null;
    seatsLeft: number | null;
    featured: boolean;
}

export interface AdRow { id: string; title: string; description: string | null; imageUrl: string | null; linkUrl: string | null; linkLabel: string | null }
export interface VideoRow { id: string; title: string; description: string | null; videoUrl: string; category: string | null }
export interface LinkRow { id: string; label: string; url: string; description: string | null }

export interface SiteSettingsRow {
    id: string;
    missionBadge: string | null;
    missionTitle: string | null;
    missionDescription: string | null;
    contactEmail: string | null;
    contactResponseTime: string | null;
    officeAddress: string | null;
    officeLat: number | null;
    officeLng: number | null;
}

export interface SiteContentPayload {
    testimonials: TestimonialRow[];
    teamMembers: TeamMemberRow[];
    socialLinks: SocialLinkRow[];
    aboutValues: AboutValueRow[];
    aboutCommitments: AboutCommitmentRow[];
    /** page -> sectionKey -> payload, generic content-block rows (landing_sections table), already isVisible-filtered server-side. */
    sections: Record<string, Record<string, unknown>>;
    faqs: FaqRow[];
    results?: ResultRow[];
    gallery?: GalleryRow[];
    ads?: AdRow[];
    videos?: VideoRow[];
    links?: LinkRow[];
    settings: SiteSettingsRow | null;
}

/** Same env-var/localhost-fallback convention as `admin`/`teach`'s
 * `getApiBaseUrl()` in `src/lib/portal.ts` - never hardcode a service port
 * here, match the existing gateway-base pattern across frontends. */
export function getApiBaseUrl(): string {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined") {
        const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
        if (isLocal) return `http://${window.location.hostname}:3101`;
    }
    return "http://localhost:3101";
}

/** Server-side fetch for the initial SSR paint - revalidated on a short
 * cadence so admin edits show up without a full redeploy, but never throws:
 * a down/misconfigured backend must not break the page render, every
 * consumer falls back to its own hardcoded default content on `null`. */
export async function fetchSiteContent(): Promise<SiteContentPayload | null> {
    try {
        const res = await fetch(`${getApiBaseUrl()}/site-content`, { next: { revalidate: 60 } });
        if (!res.ok) return null;
        const json = await res.json();
        if (!json?.success) return null;
        return json as SiteContentPayload;
    } catch {
        return null;
    }
}

/** Client-side SWR fetcher - same endpoint, browser-side, GET-only. */
export async function siteContentFetcher(): Promise<SiteContentPayload | null> {
    const res = await fetch(`${getApiBaseUrl()}/site-content`);
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success) return null;
    return json as SiteContentPayload;
}

/** Per-page `<title>`/description from the admin-editable `seo` config, for
 * `generateMetadata`. Falls back to the built-in default on any failure. */
export async function fetchSeo(page: string) {
    const content = await fetchSiteContent();
    return readConfig(content?.sections, "seo", page, DEFAULT_SEO[page] ?? { title: "SRCC", description: "" });
}

async function getJson<T>(path: string, revalidate = 60): Promise<T | null> {
    try {
        const res = await fetch(`${getApiBaseUrl()}${path}`, { next: { revalidate } });
        if (!res.ok) return null;
        const json = await res.json();
        return json?.success ? (json as T) : null;
    } catch {
        return null;
    }
}

export async function fetchBlogPosts(): Promise<BlogPostSummary[] | null> {
    const json = await getJson<{ posts: BlogPostSummary[] }>("/site-content/blog");
    return json ? json.posts : null;
}

export async function fetchBlogPost(slug: string): Promise<BlogPost | null> {
    const json = await getJson<{ post: BlogPost }>(`/site-content/blog/${encodeURIComponent(slug)}`);
    return json ? json.post : null;
}

export async function fetchCatalogue(): Promise<CatalogueItem[] | null> {
    const json = await getJson<{ items: CatalogueItem[] }>("/public/catalogue");
    return json ? json.items : null;
}

/** Browser-side SWR fetchers for the same endpoints (GET-only). */
export async function clientJsonFetcher<T>(path: string): Promise<T | null> {
    const res = await fetch(`${getApiBaseUrl()}${path}`);
    if (!res.ok) return null;
    const json = await res.json();
    return json?.success ? (json as T) : null;
}
