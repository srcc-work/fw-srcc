"use client";

import { createContext, type ReactNode } from "react";
import useSWR from "swr";
import { siteContentFetcher, type SiteContentPayload } from "@/lib/siteContent";

export interface SiteContentContextValue {
    /** `null` = fetch failed or hasn't resolved yet (SSR-provided `initialData`
     * makes this rare on first paint); consumers fall back to their own
     * hardcoded defaults in that case. */
    data: SiteContentPayload | null;
    isLoading: boolean;
}

export const SiteContentContext = createContext<SiteContentContextValue>({ data: null, isLoading: false });

/** Wraps the server-fetched `initialData` (real SSR first paint, see
 * `fetchSiteContent`) in SWR seeded via `fallbackData` - zero duplicate
 * fetch on mount, no loading flash, then silently revalidates client-side.
 * GET-only: admin CMS mutations are plain fetch elsewhere, never routed
 * through this. */
export function SiteContentProvider({
    initialData,
    children,
}: {
    initialData: SiteContentPayload | null;
    children: ReactNode;
}) {
    const { data, isLoading } = useSWR<SiteContentPayload | null>("site-content", siteContentFetcher, {
        fallbackData: initialData ?? undefined,
        revalidateOnFocus: false,
    });

    return (
        <SiteContentContext.Provider value={{ data: data ?? null, isLoading }}>
            {children}
        </SiteContentContext.Provider>
    );
}
