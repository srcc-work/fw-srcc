"use client";
// Identical in teach, class and admin: change all three.
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

const PARAM = "screen";

export const screenInUrl = () => new URLSearchParams(window.location.search).get(PARAM);

export function writeScreen(token: string | null, mode: "push" | "replace") {
    const url = new URL(window.location.href);
    if (token) url.searchParams.set(PARAM, token); else url.searchParams.delete(PARAM);
    window.history[mode === "push" ? "pushState" : "replaceState"](null, "", url.pathname + url.search + url.hash);
}

/** The address the next screen to open belongs to. Set here, collected by `Modal`. */
export const nextScreen: { token: string | null; pushed: boolean } = { token: null, pushed: false };

/** Every address whose screen is open right now, oldest first, so a screen that is drawn again keeps its own. */
export const openTokens: string[] = [];
const track = (before: string | null, after: string | null) => {
    const at = before ? openTokens.indexOf(before) : -1;
    if (at >= 0) openTokens.splice(at, 1);
    if (after && !openTokens.includes(after)) openTokens.push(after);
};

const tokenOf = (name: string, value: unknown) =>
    !value ? null : value === true ? name : `${name}.${typeof value === "string" ? value : (value as { id?: string }).id ?? "open"}`;

/**
 * `useState` for "which screen is open", kept in the address: `?screen=enquiry.new`, `?screen=enquiry.<id>`.
 * So a screen survives a reload, can be linked to, and the browser's Back button closes it.
 * Only ids go in the address, never names. `find` turns an id back into its record once the list has loaded.
 */
export function useScreen<T>(name: string, initial: T, find?: (id: string) => T | undefined | null): [T, (next: T | ((now: T) => T)) => void] {
    const [value, setValue] = useState<T>(initial);
    const now = useRef<T>(initial);
    useSearchParams(); // re-check whenever the address changes

    const set = useCallback((next: T | ((now: T) => T)) => {
        const to = typeof next === "function" ? (next as (now: T) => T)(now.current) : next;
        const token = tokenOf(name, to), before = tokenOf(name, now.current);
        now.current = to;
        track(before, token);
        setValue(to);
        if (!token || token === before) return; // closing tidies the address when the screen goes away
        writeScreen(token, before ? "replace" : "push");
        nextScreen.token = token;
        nextScreen.pushed = !before;
    }, [name]);

    useEffect(() => {
        if (tokenOf(name, now.current)) return;
        const token = screenInUrl();
        let found: unknown;
        if (token === name) found = true;
        else if (token?.startsWith(`${name}.`)) { const id = token.slice(name.length + 1); found = id === "new" ? "new" : find?.(id); }
        if (!found) return;
        now.current = found as T;
        track(null, token);
        nextScreen.token = token;
        nextScreen.pushed = false;
        setValue(found as T);
    });

    useEffect(() => () => track(tokenOf(name, now.current), null), [name]);

    return [value, set];
}
