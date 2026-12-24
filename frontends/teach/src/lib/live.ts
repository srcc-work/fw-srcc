"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/** Live-update state shared by the notifications socket, the refresher and the header (identical in teach, class and admin). */
export interface LiveState { connected: boolean; updatedAt: number | null }

const CHANGED = "srcc:changed";
const REFRESHED = "srcc:refreshed";
let state: LiveState = { connected: false, updatedAt: null };
const initial = state;
const listeners = new Set<() => void>();

export function setLiveState(next: Partial<LiveState>) {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
}

export function useLiveState(): LiveState {
    return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state, () => initial);
}

/** Something changed on the server: every open screen should refresh soon. */
export const announceChange = () => window.dispatchEvent(new Event(CHANGED));
export function onChange(fn: () => void) {
    window.addEventListener(CHANGED, fn);
    return () => window.removeEventListener(CHANGED, fn);
}

export const announceRefresh = () => window.dispatchEvent(new Event(REFRESHED));

/** For screens that load data without SWR: runs `fn` whenever the app refreshes itself. */
export function useLiveRefresh(fn: () => void) {
    const latest = useRef(fn);
    useEffect(() => { latest.current = fn; });
    useEffect(() => {
        const run = () => latest.current();
        window.addEventListener(REFRESHED, run);
        return () => window.removeEventListener(REFRESHED, run);
    }, []);
}
