"use client";

import { useEffect } from "react";
import { useSWRConfig } from "swr";
import { announceRefresh, onChange, setLiveState, useLiveState } from "@/lib/live";

const STALE_MS = 30_000; // coming back to the tab after this long refreshes it
const FALLBACK_MS = 60_000; // how often to refresh while the live connection is down

/** A refresh must never overwrite something being typed or sit under an open dialog. */
function isEditing() {
    if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return true;
    if (document.querySelector("[data-screen] :is(form, input, textarea)")) return true;
    const el = document.activeElement;
    if (el instanceof HTMLInputElement) return !["search", "checkbox", "radio", "button"].includes(el.type);
    return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement | null)?.isContentEditable === true;
}

/**
 * The one place that decides when screens refresh by themselves: when the server says
 * something changed, when the tab is opened again, when the network returns, and on a
 * timer while the live connection is down. Identical in teach, class and admin.
 */
export function LiveSync() {
    const { mutate } = useSWRConfig();
    const { connected } = useLiveState();

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        let last = Date.now();
        const refresh = () => {
            timer = undefined;
            if (document.hidden) return; // the tab refreshes when it is opened again
            if (isEditing()) { timer = setTimeout(refresh, 1500); return; }
            last = Date.now();
            mutate(() => true);
            announceRefresh();
            setLiveState({ updatedAt: last });
        };
        // The random part keeps a whole batch of students from asking at the same instant.
        const soon = () => { timer ??= setTimeout(refresh, 300 + Math.random() * 900); };
        const changed = () => { if (document.hidden) last = 0; else soon(); };
        const back = () => { if (!document.hidden && Date.now() - last > STALE_MS) soon(); };

        const off = onChange(changed);
        document.addEventListener("visibilitychange", back);
        window.addEventListener("focus", back);
        window.addEventListener("online", soon);
        const poll = connected ? undefined : setInterval(back, FALLBACK_MS);
        return () => {
            off();
            clearTimeout(timer);
            clearInterval(poll);
            document.removeEventListener("visibilitychange", back);
            window.removeEventListener("focus", back);
            window.removeEventListener("online", soon);
        };
    }, [mutate, connected]);

    return null;
}
