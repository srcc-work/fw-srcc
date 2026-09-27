"use client";

import { PageMasthead } from "@/components/landing/PageMasthead";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_APPLY_HERO } from "@/lib/pageConfig";

export function ApplyHero() {
    const cfg = useLandingConfig("apply", "hero", DEFAULT_APPLY_HERO);
    return <PageMasthead path={cfg.path} title={cfg.title} lede={cfg.lede} />;
}
