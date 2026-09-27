"use client";

import { PageMasthead } from "@/components/landing/PageMasthead";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_REGISTER_HERO } from "@/lib/pageConfig";

export function RegisterHero() {
    const cfg = useLandingConfig("register", "hero", DEFAULT_REGISTER_HERO);
    return <PageMasthead path={cfg.path} title={cfg.title} lede={cfg.lede} />;
}
