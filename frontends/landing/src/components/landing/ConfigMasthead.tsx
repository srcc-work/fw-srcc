"use client";

import { PageMasthead } from "@/components/landing/PageMasthead";
import { useLandingConfig } from "@/hooks/useSiteContent";
import type { MastheadConfig } from "@/lib/pageConfig";

/** Masthead whose path/title/lede come from the admin-editable `<page>/hero`
 * config row, falling back to the built-in default. */
export function ConfigMasthead({ page, fallback }: { page: string; fallback: MastheadConfig }) {
    const cfg = useLandingConfig(page, "hero", fallback);
    return <PageMasthead path={cfg.path} title={cfg.title} lede={cfg.lede} />;
}
