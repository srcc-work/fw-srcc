"use client";
import { useEffect } from "react";

export function CookiePurgeShim() {
    useEffect(() => {
        if (typeof document === "undefined") return;
        
        // This issue is specific to localhost where all portals share the same cookie domain.
        // If the total cookie size is getting dangerously close to Nginx's typical 8KB limit,
        // we preemptively clear cookies from OTHER portals to prevent 400 Bad Request on OAuth.
        if (window.location.hostname === "localhost") {
            const cookieStr = document.cookie;
            if (cookieStr.length > 4000) {
                console.warn("[CookiePurgeShim] Localhost cookie bloat detected. Pruning other portal cookies...");
                const cookies = cookieStr.split("; ");
                for (const cookie of cookies) {
                    const eqPos = cookie.indexOf("=");
                    const name = eqPos > -1 ? cookie.substring(0, eqPos) : cookie;
                    
                    // The auth portal only needs its own things (and maybe supabase auth).
                    // We can safely delete host-at, admin-at, learn-at, etc.
                    if (name.startsWith("host-at") || name.startsWith("admin-at") || name.startsWith("learn-at")) {
                        document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
                    }
                }
            }
        }
    }, []);

    return null;
}
