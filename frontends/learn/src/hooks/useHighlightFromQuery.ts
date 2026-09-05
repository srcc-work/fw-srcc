"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

// Notification deep-links pass ?highlight=<entityId> alongside the page
// navigation. Call this on any page that renders a list of items with a
// matching `id={`${prefix}-${item.id}`}` DOM id, and it'll scroll to and
// briefly flash that item once it's rendered.
export function useHighlightFromQuery(prefix: string) {
    const searchParams = useSearchParams();
    const highlight = searchParams.get("highlight");

    useEffect(() => {
        if (!highlight) return;
        const id = `${prefix}-${highlight}`;

        // The target item may still be in flight (e.g. a just-published exam
        // whose SWR cache is only now being force-revalidated) when this page
        // first mounts, so a single delayed check can miss it — poll for up
        // to ~6s instead of checking once at a fixed delay.
        let attempts = 0;
        const maxAttempts = 20;
        const interval = setInterval(() => {
            attempts++;
            const el = document.getElementById(id);
            if (el) {
                clearInterval(interval);
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                el.classList.add("notif-highlight");
                setTimeout(() => el.classList.remove("notif-highlight"), 2500);
            } else if (attempts >= maxAttempts) {
                clearInterval(interval);
            }
        }, 300);
        return () => clearInterval(interval);
    }, [highlight, prefix]);
}
