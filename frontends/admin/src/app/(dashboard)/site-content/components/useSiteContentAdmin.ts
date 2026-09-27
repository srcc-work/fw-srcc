"use client";

import useSWR from "swr";
import { apiFetch } from "@/lib/portal";

export interface SectionRow {
    id: string;
    page: string;
    sectionKey: string;
    isVisible: boolean;
    sortOrder: number;
    payload: any;
}

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

/** Admin read of every site-content row, hidden ones included (the public
 * `/site-content` filters them out, so it can't drive an editor). */
export function useSiteContentAdmin(token: string) {
    const swr = useSWR(token ? ["/admin/site-content/all", token] : null, fetcher);
    const sections: SectionRow[] = swr.data?.landingSections ?? [];
    const find = (page: string, sectionKey: string) => sections.find((s) => s.page === page && s.sectionKey === sectionKey) ?? null;
    return { ...swr, sections, find };
}

/** Update an existing landing_sections row, or create it when the config row
 * was never seeded. */
export async function saveSection(
    token: string,
    existing: SectionRow | null,
    page: string,
    sectionKey: string,
    patch: Partial<Pick<SectionRow, "payload" | "isVisible" | "sortOrder">>,
) {
    if (existing) {
        return apiFetch(`/admin/site-content/landingSections/${existing.id}`, token, { method: "PATCH", body: JSON.stringify(patch) });
    }
    return apiFetch("/admin/site-content/landingSections", token, {
        method: "POST",
        body: JSON.stringify({ page, sectionKey, isVisible: true, sortOrder: 0, payload: {}, ...patch }),
    });
}
