"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { getLoginUrl, supabase, getApiBaseUrl, apiFetch } from "@/lib/portal";

const verifyAdminSession = async (token: string): Promise<boolean> => {
    try {
        const res = await fetch(`${getApiBaseUrl()}/auth/verify-admin`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        return data.success === true;
    } catch (e) {
        return false;
    }
};

export type PortalUser = {
    email?: string;
    user_metadata?: { full_name?: string; role?: string; avatar_url?: string };
};
export type PortalSession = { access_token: string; user: PortalUser };

interface AdminContextProps {
    session: PortalSession | null;
    user: PortalUser | undefined;
    // Live DB-backed name (see /auth/me -> authMiddleware.verifyToken, which
    // always re-reads users.fullName fresh) - session.user.user_metadata.full_name
    // is a JWT claim baked in at token-mint time and goes stale the moment an
    // admin renames this user elsewhere, until the JWT itself refreshes.
    fullName: string | undefined;
    loading: boolean;
}

const AdminContext = createContext<AdminContextProps | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const [session, setSession] = useState<PortalSession | null>(null);
    const [loading, setLoading] = useState(true);
    const [isInitializing, setIsInitializing] = useState(true);
    const [fullName, setFullName] = useState<string | undefined>(undefined);

    useEffect(() => {
        if (!session?.access_token) {
            setFullName(undefined);
            return;
        }
        let cancelled = false;
        apiFetch("/auth/me", session.access_token)
            .then((res: any) => {
                if (!cancelled && res?.user?.fullName) setFullName(res.user.fullName);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [session?.access_token]);

    const authAttempted = React.useRef(false);

    // This must be declared (and therefore run, React fires effects in
    // declaration order) BEFORE the defensive re-strip effect further down.
    // That effect unconditionally clears any hash containing "access_token" -
    // if it ran first on the very first mount, it would wipe out a fresh
    // login's hash before this effect ever got to read it, silently falling
    // through to "no session found" and bouncing straight back to login. This
    // ordering is what actually fixes the admin login redirect loop; the
    // activate-portal/listener-race fixes below are real correctness fixes
    // too, but this ordering bug was the reproducible root cause.
    useEffect(() => {
        let mounted = true;
        if (authAttempted.current) return;
        authAttempted.current = true;

        const initializeAuth = async () => {
            // Handle hash tokens from redirect
            if (typeof window !== "undefined" && window.location.hash) {
                const hashParams = new URLSearchParams(
                    window.location.hash.substring(1),
                );
                const at = hashParams.get("access_token");
                const rt = hashParams.get("refresh_token");
                if (at && rt) {
                    // Clear the hash immediately. (Next's router.replace was tried
                    // here instead of the raw History API - it turned out to actively
                    // preserve the existing hash fragment across the navigation
                    // instead of clearing it, presumably for anchor-scroll support,
                    // making things worse. The raw API is the one that reliably
                    // clears it; the stray-hash-reappearing-on-nav issue is handled
                    // separately below by re-stripping on every route change.)
                    window.history.replaceState(
                        null,
                        "",
                        window.location.pathname,
                    );
                    const { data, error } = await supabase.setSession({
                        access_token: at,
                        refresh_token: rt,
                    });
                    if (error) console.error("setSession error:", error);
                    if (data?.session && mounted) {
                        // Same activate-portal + refresh step the normal session-fetch
                        // path below always does - this was missing here, which meant
                        // a fresh hash-token landing (right after auth's handoff) never
                        // got the admin_role claim stamped into its JWT before
                        // verify-admin ran. verify-admin itself only checks the real DB
                        // role so it didn't actually fail because of that, but skipping
                        // it left this path meaningfully different from the normal one
                        // for no reason - matching it removes a class of bugs here.
                        let s = data.session;
                        try {
                            await apiFetch(
                                "/auth/activate-portal",
                                s.access_token,
                                { method: "POST" },
                            );
                            const { data: refreshed, error: refreshErr } =
                                await supabase.refreshSession();
                            if (refreshed?.session && !refreshErr) s = refreshed.session;
                        } catch (err) {
                            console.error("Portal activation failed:", err);
                        }
                        const isValid = await verifyAdminSession(
                            s.access_token,
                        );
                        if (isValid) {
                            setSession({
                                access_token: s.access_token,
                                user: s.user,
                            });
                            setLoading(false);
                            setIsInitializing(false);
                            return;
                        } else {
                            await supabase.signOut({ scope: "local" });
                        }
                    }
                }
            }

            // Normal session fetch
            const {
                data: { session: initialSession },
            } = await supabase.getSession();
            let s = initialSession;
            if (mounted) {
                if (s?.user) {
                    try {
                        await apiFetch(
                            "/auth/activate-portal",
                            s.access_token,
                            { method: "POST" },
                        );
                        const { data, error } =
                            await supabase.refreshSession();
                        if (data?.session && !error) s = data.session;
                    } catch (err) {
                        console.error("Portal activation failed:", err);
                    }

                    const isValid = await verifyAdminSession(s!.access_token);
                    if (isValid) {
                        setSession({
                            access_token: s!.access_token,
                            user: s!.user,
                        });
                        setLoading(false);
                    } else {
                        await supabase.signOut({ scope: "local" });
                        window.location.href =
                            getLoginUrl() + "?return_to=/admin&role=ADMIN";
                    }
                } else {
                    window.location.href =
                        getLoginUrl() + "?return_to=/admin&role=ADMIN";
                }
                setIsInitializing(false);
            }
        };

        void initializeAuth();

        const {
            data: { subscription },
        } = supabase.onAuthStateChange(async (event, s) => {
            if (!mounted) return;
            // Skip ALL events while initializeAuth is still running, not just
            // INITIAL_SESSION - supabase.setSession() inside the hash-token
            // path above fires its own SIGNED_IN event, which this listener was
            // already subscribed to by the time it fired, so it was independently
            // racing initializeAuth's own continuation: both calling
            // verifyAdminSession/setSession for the same login, with whichever
            // one settled last (nondeterministically) able to send the user back
            // to login even after the other branch had already confirmed a valid
            // admin session - the actual mechanism behind the "admin bounces back
            // to auth" loop. initializeAuth already handles every outcome of its
            // own auth changes itself; this listener only needs to react to auth
            // changes that happen AFTER initialization has settled.
            if (isInitializing) return;

            if (event === "SIGNED_OUT") {
                setSession(null);
                window.location.href =
                    getLoginUrl() + "?return_to=/admin&role=ADMIN";
            } else if (s?.user) {
                const isValid = await verifyAdminSession(s.access_token);
                if (isValid) {
                    setSession({ access_token: s.access_token, user: s.user });
                    setLoading(false);
                } else {
                    await supabase.signOut({ scope: "local" });
                }
            }
        });

        return () => {
            mounted = false;
            subscription.unsubscribe();
        };
    }, [isInitializing]);

    // Next's App Router client-side navigation (router.push, <Link>, including the
    // sidebar logo/nav clicks) can reintroduce a stale access_token/refresh_token
    // hash that was already stripped from the URL bar with the raw History API
    // above - its own cached copy of the URL still had the hash, and it gets
    // reapplied on the next navigation. Defensively strip it again after every
    // route change so a live session token never lingers visible in the address
    // bar, browser history, or referrer headers. Declared AFTER the effect above
    // so it can never run before that effect's synchronous hash-read on first
    // mount - see the comment up there for why that ordering matters.
    useEffect(() => {
        if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
    }, [pathname]);

    return (
        <AdminContext.Provider
            value={{ session, user: session?.user, fullName, loading }}
        >
            {children}
        </AdminContext.Provider>
    );
}

export function useAdmin() {
    const context = useContext(AdminContext);
    if (!context) {
        throw new Error("useAdmin must be used within an AdminProvider");
    }
    return context;
}
