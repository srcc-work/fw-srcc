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
        const timer = setTimeout(() => {
            const el = document.getElementById(id);
            if (!el) return;
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            el.classList.add("notif-highlight");
            setTimeout(() => el.classList.remove("notif-highlight"), 2500);
        }, 400);
        return () => clearTimeout(timer);
    }, [highlight, prefix]);
}
