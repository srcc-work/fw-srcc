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
