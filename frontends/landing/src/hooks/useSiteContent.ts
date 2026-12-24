"use client";

import { useContext } from "react";
import { SiteContentContext } from "@/components/landing/SiteContentProvider";
import type {
    AboutValueRow,
    AdRow,
    LinkRow,
    VideoRow,
    GalleryRow,
    ResultRow,
    FaqRow,
    SiteSettingsRow,
    SocialLinkRow,
    TeamMemberRow,
    TestimonialRow,
} from "@/lib/siteContent";
import { readConfig, readLayout, type LayoutConfig } from "@/lib/pageConfig";

/** Generic `landing_sections` reader. Three states:
 *  - fetch failed / not resolved yet (`data === null`) -> use the caller's hardcoded fallback, page must never blank out from a network hiccup.
 *  - fetched, but this page+key isn't in the response -> admin has hidden it (`isVisible=false`, filtered server-side) -> return `null` so the caller skips rendering.
 *  - fetched and present -> return the real DB payload. */
export function useLandingSection<T>(page: string, key: string, fallback: T): T | null {
    const { data } = useContext(SiteContentContext);
    if (data === null) return fallback;
    const value = data.sections?.[page]?.[key];
    return value === undefined ? null : (value as T);
}

export function useTestimonials(fallback: TestimonialRow[]): TestimonialRow[] {
    const { data } = useContext(SiteContentContext);
    return data === null ? fallback : data.testimonials;
}

export function useTeamMembers(fallback: TeamMemberRow[]): TeamMemberRow[] {
    const { data } = useContext(SiteContentContext);
    return data === null ? fallback : data.teamMembers;
}

export function useSocialLinks(fallback: SocialLinkRow[]): SocialLinkRow[] {
    const { data } = useContext(SiteContentContext);
    return data === null ? fallback : data.socialLinks;
}

export function useAboutValues(fallback: AboutValueRow[]): AboutValueRow[] {
    const { data } = useContext(SiteContentContext);
    return data === null ? fallback : data.aboutValues;
}

export function useAboutCommitments(fallback: { id: string; text: string }[]) {
    const { data } = useContext(SiteContentContext);
    return data === null ? fallback : data.aboutCommitments;
}

export function useFaqs(fallback: FaqRow[]): FaqRow[] {
    const { data } = useContext(SiteContentContext);
    // `faqs` can be absent on a payload from a backend that predates the table
    // (or a stale cached response) - fall back instead of crashing the page.
    return data === null ? fallback : (data.faqs ?? fallback);
}

export function useSiteSettings(fallback: SiteSettingsRow | null): SiteSettingsRow | null {
    const { data } = useContext(SiteContentContext);
    if (data === null) return fallback;
    return data.settings ?? fallback;
}

/** Admin-editable CONFIG row (form copy/options, nav, footer). Never hidden:
 * a missing row or failed fetch just means "use the built-in defaults", and
 * stored fields are merged over those defaults so old rows stay valid. */
export function useLandingConfig<T extends object>(page: string, key: string, fallback: T): T {
    const { data } = useContext(SiteContentContext);
    return readConfig(data?.sections, page, key, fallback);
}

export function usePageLayout(page: string): LayoutConfig {
    const { data } = useContext(SiteContentContext);
    return readLayout(data?.sections, page);
}

export function useResults(): ResultRow[] {
    const { data } = useContext(SiteContentContext);
    return data?.results ?? [];
}

export function useGallery(): GalleryRow[] {
    const { data } = useContext(SiteContentContext);
    return data?.gallery ?? [];
}

/** Ads, videos and links have no built-in defaults: the sections stay hidden until an admin adds some. */
export function useMedia(): { ads: AdRow[]; videos: VideoRow[]; links: LinkRow[] } {
    const { data } = useContext(SiteContentContext);
    return { ads: data?.ads ?? [], videos: data?.videos ?? [], links: data?.links ?? [] };
}
