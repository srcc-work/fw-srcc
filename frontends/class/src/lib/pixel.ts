// Thin wrapper around the Meta Pixel global `fbq` (installed via
// FacebookPixel.tsx in the root layout). Guards against `fbq` not existing
// yet - an ad blocker stripping fbevents.js, or a track call firing before
// the afterInteractive script has loaded - so a conversion event can never
// throw and break the actual user-facing success flow it's attached to.
export function trackPixelEvent(event: string, params?: Record<string, unknown>) {
    if (typeof window === "undefined") return;
    const fbq = (window as unknown as { fbq?: (...args: unknown[]) => void }).fbq;
    if (typeof fbq !== "function") return;
    if (params) fbq("track", event, params);
    else fbq("track", event);
}
