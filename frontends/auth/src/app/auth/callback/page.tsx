"use client";

import { useEffect, useState, useRef } from "react";
import { GoTrueClient } from "@supabase/gotrue-js";
import { IconLoader2 } from "@tabler/icons-react";
import Image from "next/image";
import { cookieAuthStorage, clearLegacyLocalStorageAuth } from "@/lib/cookieAuthStorage";
const Loader2 = (p: any) => <IconLoader2 {...p} />;

const Logo = require("@public/logo.png");

const AUTH_STORAGE_KEY = "auth-at";
clearLegacyLocalStorageAuth(AUTH_STORAGE_KEY);

const supabase = new GoTrueClient({
    url: (process.env.NEXT_PUBLIC_GOTRUE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!) + "/auth/v1",
    headers: {
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!}`,
        apikey: process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    },
    storageKey: AUTH_STORAGE_KEY,
    storage: cookieAuthStorage
});

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL)
        return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined") {
        const hostname = window.location.hostname;
        if (hostname === "localhost" || hostname === "127.0.0.1") {
            return `http://${hostname}:3001`;
        }
        // Was missing this branch — every non-local hostname fell through to the
        // localhost:3001 default below, which never resolves from a real user's
        // browser. That silently broke every backend call this function feeds
        // (the health-check poll, admin verification, role-switch) in production:
        // health checks always failed and burned the full ~60s timeout regardless
        // of whether the backend was actually awake, and admin logins always hit
        // "Verification failed" since /auth/verify-admin could never be reached.
        return "https://api.flextudy.in";
    }
    return "http://localhost:3001";
};

const getTargetUrl = (role: string) => {
    const normalizedRole = role?.toUpperCase();

    // Prioritize environment variables from .env files
    if (normalizedRole === "TEACHER" && process.env.NEXT_PUBLIC_TEACHER_URL)
        return process.env.NEXT_PUBLIC_TEACHER_URL;
    if (normalizedRole === "STUDENT" && process.env.NEXT_PUBLIC_STUDENT_URL)
        return process.env.NEXT_PUBLIC_STUDENT_URL;
    if (normalizedRole === "ADMIN" && process.env.NEXT_PUBLIC_ADMIN_URL)
        return process.env.NEXT_PUBLIC_ADMIN_URL;
    if (normalizedRole === "PARENT" && process.env.NEXT_PUBLIC_PARENT_URL)
        return process.env.NEXT_PUBLIC_PARENT_URL;

    if (typeof window !== "undefined") {
        const hostname = window.location.hostname;
        const protocol = window.location.protocol;

        // Local development fallbacks
        if (hostname === "localhost" || hostname === "127.0.0.1") {
            if (normalizedRole === "TEACHER") return `http://${hostname}:3007`;
            if (normalizedRole === "ADMIN") return `http://${hostname}:3009`;
            if (normalizedRole === "PARENT") return `http://${hostname}:3016`;
            return `http://${hostname}:3008`;
        }

        // Production / Vercel fallbacks: Swap "auth" for the correct portal prefix
        if (hostname.includes("auth")) {
            if (normalizedRole === "TEACHER")
                return `${protocol}//${hostname.replace("auth", "host")}`;
            if (normalizedRole === "ADMIN")
                return `${protocol}//${hostname.replace("auth", "admin")}`;
            if (normalizedRole === "PARENT")
                return `${protocol}//${hostname.replace("auth", "parent")}`;
            return `${protocol}//${hostname.replace("auth", "learn")}`;
        }

        // Fallback for custom domains
        if (normalizedRole === "TEACHER")
            return `${protocol}//host.${hostname.replace("www.", "")}`;
        if (normalizedRole === "ADMIN")
            return `${protocol}//admin.${hostname.replace("www.", "")}`;
        if (normalizedRole === "PARENT")
            return `${protocol}//parent.${hostname.replace("www.", "")}`;
        return `${protocol}//learn.${hostname.replace("www.", "")}`;
    }

    if (normalizedRole === "TEACHER") return "http://localhost:3007";
    if (normalizedRole === "ADMIN") return "http://localhost:3009";
    if (normalizedRole === "PARENT") return "http://localhost:3016";
    return "http://localhost:3008";
};

let cachedRole: string | null = null;

export default function AuthCallback() {
    const [status, setStatus] = useState("Verifying authentication...");

    useEffect(() => {
        if (typeof window !== "undefined" && !cachedRole) {
            const stored = localStorage.getItem("fslms_selected_role");
            if (stored) {
                cachedRole = stored;
                localStorage.removeItem("fslms_selected_role");
            }
        }

        const processCallback = async () => {
            try {
                // GoTrue email links (password reset, magic link, email change, invite,
                // signup confirm) all land here with a hash fragment:
                //   #access_token=...&type=recovery&...
                // The SDK parses this internally, but the callback page must inspect
                // the type BEFORE calling getSession() so it can route to the correct
                // handler page instead of always doing the normal login flow.
                if (typeof window !== "undefined") {
                    const hashParams = new URLSearchParams(window.location.hash.slice(1));
                    const linkType = hashParams.get("type");
                    if (linkType === "recovery") {
                        // Let the reset-password page own this — it listens for
                        // PASSWORD_RECOVERY and renders the set-password form.
                        window.location.replace("/auth/reset-password" + window.location.hash);
                        return;
                    }
                    if (linkType === "magiclink") {
                        // Magic link — fall through to normal session handling below
                        // (getSession will pick up the token from the hash).
                    }
                    if (linkType === "email_change") {
                        // Email change confirmed — just sign them in to their portal.
                        // No special page needed.
                    }
                    // signup (email confirm) and invite also fall through to normal flow.
                }

                const {
                    data: { session: initialSession },
                    error: sessionError,
                } = await supabase.getSession();

                if (sessionError) throw sessionError;

                if (!initialSession) {
                    // Wait for the session to be established if it's not immediate (OAuth flows)
                    const {
                        data: { subscription },
                    } = supabase.onAuthStateChange(
                        async (event, session) => {
                            if (event === "SIGNED_IN" && session) {
                                handleRedirect(session);
                                subscription.unsubscribe();
                            }
                        },
                    );

                    // Fallback timeout: if no sign-in event after 10s, redirect to login
                    setTimeout(() => {
                        if (status.includes("Verifying")) {
                            setStatus(
                                "Session timeout. Redirecting to login...",
                            );
                            window.location.href = "/";
                        }
                    }, 10000);
                    return;
                }

                // Session exists, handle it
                // Set httpOnly cookie via backend
                try {
                    await fetch(`${getApiBaseUrl()}/auth/session`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            access_token: initialSession.access_token,
                            refresh_token: initialSession.refresh_token
                        }),
                        credentials: 'include'
                    });
                } catch (e) {
                    console.error("Failed to mint session cookie:", e);
                }
                
                handleRedirect(initialSession);
            } catch (err: any) {
                console.error("Auth callback error:", err);
                setStatus(
                    `Authentication error: ${err.message}. Redirecting...`,
                );
                setTimeout(() => {
                    window.location.href = "/";
                }, 3000);
            }
        };

        processCallback();
    }, []);

    const handleRedirect = async (session: any) => {
        const searchParams = new URLSearchParams(window.location.search);
        const selectedRole = searchParams.get("selected_role") || cachedRole;

        const currentMetadataRole = session.user.user_metadata?.role;
        const finalRole = selectedRole || currentMetadataRole || "STUDENT";

        // Admins are verified directly against the DB `admins` table, always — not
        // gated on user_metadata.role being set. Admin accounts are Google-only and
        // provisioned by inserting a users/admins row manually, so a legitimate
        // admin's very first login will never have user_metadata.role set yet.
        if (finalRole === "ADMIN") {
            try {
                const apiBase = getApiBaseUrl();
                const res = await fetch(`${apiBase}/auth/verify-admin`, {
                    credentials: 'include'
                });
                const data = await res.json();
                if (!data.success) {
                    await supabase.signOut();
                    setStatus(
                        "You do not have administrative privileges. Access denied.",
                    );
                    setTimeout(() => {
                        window.location.href = "/";
                    }, 2000);
                    return;
                }
            } catch (e) {
                await supabase.signOut();
                setStatus("Verification failed. Please try again.");
                setTimeout(() => {
                    window.location.href = "/";
                }, 2000);
                return;
            }

            // Keep metadata in sync for future logins (best-effort, not load-bearing).
            if (currentMetadataRole !== "ADMIN") {
                try {
                    await supabase.updateUser({ data: { role: "ADMIN" } });
                } catch (e) {
                    console.warn("Failed to sync admin role metadata:", e);
                }
            }

            setStatus("Routing you to the admin portal...");
            const targetUrl = getTargetUrl("ADMIN");
            const urlWithToken = `${targetUrl}/#access_token=${session.access_token}&refresh_token=${session.refresh_token}`;
            window.location.href = urlWithToken;
            return;
        }

        // Non-admin new users (no role in metadata yet) have no self-serve onboarding
        // anymore — student accounts are created fully-formed via the landing page's
        // Book a Demo flow, and teacher accounts are provisioned via admin approval.
        if (!currentMetadataRole) {
            await supabase.signOut();
            setStatus(
                "Your account isn't fully set up yet. Please contact support.",
            );
            setTimeout(() => {
                window.location.href = "/";
            }, 2500);
            return;
        }

        setStatus(
            `Welcome back! Routing you to the ${finalRole.toLowerCase()} portal...`,
        );

        // Handle role switching if the selected role differs from metadata
        let currentSessionToPass = session;
        if (selectedRole && selectedRole !== currentMetadataRole) {
            try {
                const apiBase = getApiBaseUrl();
                const res = await fetch(`${apiBase}/auth/complete-profile`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    credentials: 'include',
                    body: JSON.stringify({
                        role: selectedRole,
                        phone: "",
                        location: "",
                        preferredLanguage: "",
                        studentEmail: "",
                        isSwitchRequest: true,
                    }),
                });

                const data = await res.json();
                if (data.success) {
                    const { data: updateData } = await supabase.updateUser(
                        { data: { role: selectedRole } },
                    );
                    if (updateData.user) {
                        // Fetch the freshly updated session to get the new JWT containing the updated role
                        const {
                            data: { session: newSession },
                        } = await supabase.getSession();
                        if (newSession) currentSessionToPass = newSession;
                    }
                } else {
                    // No self-serve onboarding to send them to anymore — just report it.
                    if (
                        res.status === 400 &&
                        data.error.includes("Profile not found")
                    ) {
                        setStatus(
                            `You don't have a ${selectedRole?.toLowerCase()} profile yet. Please contact support.`,
                        );
                        // Every other terminal state in this flow redirects back to
                        // login after a beat -- this one was missing it entirely, so
                        // the spinner + "Please wait while we securely authenticate
                        // your session" text just sat there forever with no way out.
                        setTimeout(() => {
                            window.location.href = "/";
                        }, 2500);
                        return;
                    }
                    console.error("Role switch failed", data.error);
                }
            } catch (e) {
                console.error("Role switch failed", e);
            }
        }

        const targetUrl = getTargetUrl(finalRole);
        const urlWithToken = `${targetUrl}/#access_token=${currentSessionToPass.access_token}&refresh_token=${currentSessionToPass.refresh_token}`;

        window.location.href = urlWithToken;
    };

    return (
        <div className="min-h-screen bg-[#f3f7fb] dark:bg-slate-950 flex flex-col items-center justify-center p-4 transition-colors duration-500 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-sm w-full text-center shadow-sm border border-slate-100 dark:border-slate-800 flex flex-col items-center gap-4">
                <div
                    className="shadow-sm rounded-lg flex items-center justify-center shrink-0 bg-[#010824] dark:bg-transparent"
                    style={{ width: 34, height: 34 }}
                >
                    <Image src={Logo} alt="Flextudy" width={27} height={27} />
                </div>
                <span className="text-sm font-extrabold text-[#0F172A] dark:text-[#E0F2FE]">
                    Flex<span className="text-[#0369A1]">tudy</span>
                </span>
                <Loader2 className="animate-spin text-sky-600 dark:text-sky-400" size={32} />
                <div>
                    <p className="text-slate-700 dark:text-slate-200 font-semibold">{status}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                        Please wait while we securely authenticate your session.
                    </p>
                </div>
                <div className="w-full h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full w-1/2 rounded-full bg-sky-500 animate-pulse" />
                </div>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500">
                © {new Date().getFullYear()} Flextudy. All rights reserved.
            </p>
        </div>
    );
}
