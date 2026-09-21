"use client";

import { useEffect } from "react";

/** Smooth-scrolls same-page `#id` link clicks (nav dropdown section
 * links, "#contact-us" CTAs, etc.) without a blanket `scroll-behavior:
 * smooth` on `html` - that property also smooths native wheel/trackpad
 * scrolling in some browsers, which made regular scrolling feel
 * oversensitive/heavy. This only intercepts explicit anchor clicks. */
export function SmoothAnchorScroll() {
    useEffect(() => {
        function onClick(e: MouseEvent) {
            const anchor = (e.target as HTMLElement | null)?.closest("a[href*='#']") as HTMLAnchorElement | null;
            if (!anchor) return;

            const url = new URL(anchor.href, window.location.href);
            if (url.pathname !== window.location.pathname || !url.hash) return;

            const target = document.getElementById(url.hash.slice(1));
            if (!target) return;

            e.preventDefault();
            target.scrollIntoView({ behavior: "smooth", block: "start" });
            window.history.pushState(null, "", url.hash);
        }

        document.addEventListener("click", onClick);
        return () => document.removeEventListener("click", onClick);
    }, []);

    return null;
}
