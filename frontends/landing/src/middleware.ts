import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const getApiBaseUrl = () => process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";
const getIsLocal = () => process.env.NODE_ENV === "development";
// Prelaunch redirect used to happen client-side (MaintenanceGate): the real
// landing page rendered first, THEN a fetch resolved and the browser did a
// full-page navigation to the prelaunch site — a visible flash of the wrong
// page before jumping away. Deciding this at the edge means a prelaunch
// visitor never receives the landing page's HTML at all, so there's nothing
// to flash. Cached briefly so this doesn't add a live backend round-trip to
// every single request; MaintenanceGate keeps its own client-side check as a
// backstop for the rare case an admin flips the flag mid-cache-window.
export async function middleware(request: NextRequest) {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${getApiBaseUrl()}/platform/status`, {
            signal: controller.signal,
            next: { revalidate: 30 },
        });
        clearTimeout(timeout);
        if (!res.ok) return NextResponse.next();

        const data = await res.json();
        if (data.success && data.prelaunchMode && data.prelaunchUrl && !getIsLocal()) {
            return NextResponse.redirect(data.prelaunchUrl, 307);
        }
    } catch {
        // Fail open — a broken/slow status check must never block the real site.
    }
    return NextResponse.next();
}

export const config = {
    matcher: [
        // Every route except static assets, images, and Next internals —
        // running this on every asset request would be pure overhead for a
        // gate that only ever needs to run once per page navigation.
        "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js|woff2?)$).*)",
    ],
};
