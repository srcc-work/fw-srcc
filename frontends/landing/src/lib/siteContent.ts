const getApiBaseUrl = () => process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";

export interface Testimonial {
    id: string;
    quote: string;
    name: string;
    role: string;
    rating: number;
}

export interface TeamMember {
    id: string;
    name: string;
    role: string;
    bio: string | null;
    imageUrl: string | null;
}

export interface SocialLink {
    id: string;
    platform: string;
    label: string;
    href: string;
}

export interface AboutValue {
    id: string;
    icon: string;
    title: string;
    description: string;
}

export interface AboutCommitment {
    id: string;
    text: string;
}

export interface SiteSettings {
    missionBadge: string | null;
    missionTitle: string | null;
    missionDescription: string | null;
    contactEmail: string | null;
    contactResponseTime: string | null;
    officeAddress: string | null;
    officeLat: number | null;
    officeLng: number | null;
}

export interface SiteContent {
    testimonials: Testimonial[];
    teamMembers: TeamMember[];
    socialLinks: SocialLink[];
    aboutValues: AboutValue[];
    aboutCommitments: AboutCommitment[];
    settings: SiteSettings | null;
}

// Server-only — called from a page/layout server component, never from a client
// component. `cache: 'no-store'` both guarantees a fresh read on every page load
// (this content is admin-editable and should reflect immediately, not sit behind
// any cache) and opts the calling route into dynamic rendering automatically, so
// no extra `export const dynamic` is needed anywhere this is called from.
export async function getSiteContent(): Promise<SiteContent | null> {
    try {
        // A backend that's down outright (connection refused) already hits the
        // catch below fast. A backend that's merely hung — accepting the TCP
        // connection but never responding, e.g. mid-OOM-recovery with nginx's
        // own proxy_read_timeout still counting down — doesn't: an un-timed-out
        // fetch here can stall past the hosting platform's own serverless
        // function execution limit, which kills the whole page render before
        // this try/catch ever gets a chance to return the graceful `null`
        // fallback every consumer already expects. Same defensive pattern as
        // middleware.ts's platform-status check.
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(`${getApiBaseUrl()}/site-content`, { cache: "no-store", signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) return null;
        const data = await res.json();
        if (!data?.success) return null;
        return {
            testimonials: data.testimonials ?? [],
            teamMembers: data.teamMembers ?? [],
            socialLinks: data.socialLinks ?? [],
            aboutValues: data.aboutValues ?? [],
            aboutCommitments: data.aboutCommitments ?? [],
            settings: data.settings ?? null,
        };
    } catch {
        // Backend unreachable — every consumer must render its section as
        // empty/omitted rather than crash the page (see each usage site).
        return null;
    }
}
