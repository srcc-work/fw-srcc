"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
    Check as TgCheck,
    Eye as TgEye,
    EyeDisabled as TgEyeOff,
    Reload as TgLoader,
    ArrowLeft as TgArrowLeft,
    Envelope1 as TgMailCheck,
} from "@tailgrids/icons";
const Check = (p: any) => <TgCheck {...p} />;
const Eye = (p: any) => <TgEye {...p} />;
const EyeOff = (p: any) => <TgEyeOff {...p} />;
const Loader2 = (p: any) => <TgLoader {...p} />;
const ArrowLeft = (p: any) => <TgArrowLeft {...p} />;
const MailCheck = (p: any) => <TgMailCheck {...p} />;

import { GoTrueClient } from "@supabase/gotrue-js";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { cookieAuthStorage, clearLegacyLocalStorageAuth, setRememberMe } from "@/lib/cookieAuthStorage";
import { Input as TgInput } from "@/components/tailgrids/core/input";
import { Button as TgButton } from "@/components/tailgrids/core/button";
import { Checkbox } from "@/components/tailgrids/core/checkbox";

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
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined") {
        const hostname = window.location.hostname;
        if (hostname === "localhost" || hostname === "127.0.0.1") return `http://${hostname}:3101`;
        // See the matching fix in auth/callback/page.tsx - this was missing the
        // production fallback entirely, so the pre-warm ping below silently hit
        // localhost:3101 and failed on every real login, never actually warming
        // anything up.
        return "https://srcc-gateway.onrender.com";
    }
    return "http://localhost:3101";
};

import { useRouter } from "next/navigation";
import { Mascot, type MascotPose } from "@/components/mascot/Mascot";
import { TwoStepForm, needsTwoStep } from "@/components/TwoStepForm";

export default function AuthForm() {
    const router = useRouter();
    const { colorScheme } = useColorScheme();
    const [mode, setMode] = useState<"login" | "forgot-password" | "two-step">("login");
    const [role, setRole] = useState<
        "STUDENT" | "TEACHER" | "ADMIN"
    >("STUDENT");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [resetSent, setResetSent] = useState(false);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const turnstileRef = useRef<TurnstileInstance>(null);
    const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    const landingUrl = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3110";
    const [rememberMe, setRememberMeChecked] = useState(true);
    const [agreedToPolicy, setAgreedToPolicy] = useState(false);

    // Powers the "Continue as ..." shortcut below - only shown when a session
    // already exists AND that account actually has a DB row for the currently
    // selected role tab.
    const [existingEmail, setExistingEmail] = useState<string | null>(null);
    const [existingRoles, setExistingRoles] = useState<string[] | null>(null);

    useEffect(() => {
        supabase.getSession().then(async ({ data: { session } }) => {
            if (!session) return;
            setExistingEmail(session.user.email ?? null);
            try {
                const res = await fetch(`${getApiBaseUrl()}/auth/me`, {
                    credentials: 'include'
                });
                const data = await res.json();
                if (data.success) setExistingRoles(data.user.roles || []);
            } catch {
                // Silent - this only powers an optional shortcut button, never blocks login.
            }
        });
    }, []);

    const [form, setForm] = useState({
        email: "",
        password: "",
    });

    // Penny looks away while a password is typed, and is puzzled when something went wrong.
    const [typing, setTyping] = useState<string | null>(null);
    const pose: MascotPose = typing === "password" && !showPassword ? "hide" : error ? "lost" : mode === "forgot-password" ? (resetSent ? "cheer" : "search") : mode === "two-step" ? "point" : typing === "email" ? "read" : "wave";

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const selectRole = (r: "STUDENT" | "TEACHER" | "ADMIN") => {
        setRole(r);
        setError(null);
        setResetSent(false);
        setMode("login");
    };

    const switchToForgotPassword = () => {
        setError(null);
        setResetSent(false);
        setMode("forgot-password");
    };

    const switchToLogin = () => {
        setError(null);
        setResetSent(false);
        setMode("login");
    };

    // Admin Google OAuth login - hidden 2026-09-16, admin now uses the same
    // email/password form as student/teacher. Kept here, not deleted, in case
    // Google sign-in for admin needs to come back.
    // const handleGoogleAuth = async () => {
    //     setError(null);
    //     // Supabase's OAuth redirect may drop query params, so stash the intended
    //     // role (always ADMIN here) for callback/page.tsx to read back.
    //     if (typeof window !== "undefined") {
    //         localStorage.setItem("fslms_selected_role", "ADMIN");
    //     }
    //     const redirectTo =
    //         process.env.NEXT_PUBLIC_AUTH_CALLBACK_URL ||
    //         `${window.location.origin}/auth/callback`;
    //
    //     const { error: oauthError } = await supabase.signInWithOAuth({
    //         provider: "google",
    //         options: {
    //             redirectTo,
    //             queryParams: {
    //                 access_type: "offline",
    //                 prompt: "consent",
    //             },
    //         },
    //     });
    //
    //     if (oauthError) setError(oauthError.message);
    // };

    const openPortal = async () => {
        const { data: { session } } = await supabase.getSession();
        if (!session) throw new Error("Session could not be established");
        router.push(`/auth/callback?selected_role=${role}#access_token=${session.access_token}&refresh_token=${session.refresh_token}`);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        if (turnstileSiteKey && !captchaToken) {
            setError("Please wait a moment for the security check to finish, then try again.");
            setLoading(false);
            return;
        }

        if (mode === "login" && !agreedToPolicy) {
            setError("Please agree to the Privacy Policy to continue.");
            setLoading(false);
            return;
        }

        try {
            if (mode === "forgot-password") {
                // Self-hosted GoTrue has no SMTP configured (see docker-compose.yml),
                // so calling supabase.resetPasswordForEmail() directly against GoTrue
                // silently can't deliver anything. The backend generates the link via
                // the admin API and sends it itself via Gmail instead.
                const res = await fetch(`${getApiBaseUrl()}/auth/forgot-password`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: form.email }),
                });
                if (!res.ok) throw new Error("Failed to send reset email. Please try again.");
                setResetSent(true);
                return;
            }

            setRememberMe(rememberMe);
            const { error: signInError } =
                await supabase.signInWithPassword({
                    email: form.email,
                    password: form.password,
                    options: { captchaToken: captchaToken || undefined },
                });
            if (signInError) throw signInError;

            if (await needsTwoStep(supabase)) {
                setMode("two-step");
                return;
            }
            await openPortal();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
            // Turnstile tokens are single-use - always get a fresh one for the next attempt.
            turnstileRef.current?.reset();
            setCaptchaToken(null);
        }
    };

    const isAdmin = role === "ADMIN";

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="relative z-10"
        >
            <Mascot pose={pose} size={92} className="mb-3" />
            <div className="mb-5">
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-neutral-900 dark:text-white h-10">
                    <AnimatePresence mode="wait">
                        <motion.span
                            key={mode === "two-step" ? mode : isAdmin ? "admin" : mode}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.15 }}
                            className="block"
                        >
                            {mode === "two-step" && "Enter your code"}
                            {isAdmin && mode !== "two-step" && "Admin sign in"}
                            {!isAdmin && mode === "login" && "Sign in to continue"}
                            {!isAdmin && mode === "forgot-password" && "Reset your password"}
                        </motion.span>
                    </AnimatePresence>
                </h1>
                <p className="mt-2 text-sm text-neutral-500 dark:text-slate-400">
                    {mode === "two-step"
                        ? "Two-step sign-in is on for this account."
                        : isAdmin
                        ? "Restricted to accounts added by an existing administrator."
                        : mode === "login"
                          ? "See your classes, tests and records."
                          : "Enter your email and we'll send you a link to reset your password."}
                </p>
            </div>

            {mode === "login" && (
                <div role="group" aria-label="Sign in as" className="mb-6 grid grid-cols-3 gap-2.5">
                    {[
                        { id: "STUDENT", label: "Student" },
                        { id: "TEACHER", label: "Teacher" },
                        { id: "ADMIN", label: "Admin" },
                    ].map((r) => {
                        const isSelected = role === r.id;
                        return (
                            <button
                                key={r.id}
                                type="button"
                                onClick={() => selectRole(r.id as any)}
                                aria-pressed={isSelected}
                                className={`min-h-11 rounded-lg text-sm font-semibold ${
                                    isSelected
                                        ? "press bg-[#11224E] text-white dark:bg-[#F87B1B] dark:[--face:#ad4c06]"
                                        : "press press-line border border-slate-300 bg-white text-slate-600 hover:text-[#11224E] dark:border-white/15 dark:bg-slate-900 dark:text-slate-300 dark:[--face:#263349]"
                                }`}
                            >
                                {r.label}
                            </button>
                        );
                    })}
                </div>
            )}

            <AnimatePresence mode="popLayout" initial={false}>
            {/* Admin Google-OAuth block hidden 2026-09-16 - admin falls through to
                the same email/password form branch below as student/teacher now. */}
            {mode === "two-step" ? (
                <TwoStepForm
                    key="two-step"
                    auth={supabase}
                    onDone={() => openPortal().catch((err) => { switchToLogin(); setError(err.message); })}
                    onCancel={() => { supabase.signOut({ scope: "local" }).catch(() => {}); switchToLogin(); }}
                />
            ) : mode === "forgot-password" && resetSent ? (
                <motion.div
                    key="reset-sent"
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-col items-center text-center gap-3 py-6"
                >
                    <div className="w-12 h-12 rounded-full bg-emerald-600 flex items-center justify-center">
                        <MailCheck size={24} className="text-white" />
                    </div>
                    <p className="font-semibold text-neutral-900 dark:text-white">Check your inbox</p>
                    <p className="text-sm text-neutral-500 dark:text-slate-400">
                        We&apos;ve sent a password reset link to{" "}
                        <span className="font-medium text-neutral-700 dark:text-slate-300">{form.email}</span>.
                    </p>
                    <button
                        type="button"
                        onClick={switchToLogin}
                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F87B1B] hover:underline"
                    >
                        <ArrowLeft size={16} /> Back to login
                    </button>
                </motion.div>
            ) : (
                <motion.form
                    key="form"
                    layout
                    onSubmit={handleSubmit}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-6"
                >
                    <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                            key={mode}
                            layout
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.2 }}
                            className="flex flex-col gap-4"
                        >
                            <div>
                                <label htmlFor="login-email" className="block text-sm font-medium text-neutral-700 dark:text-slate-300 mb-2">
                                    Email
                                </label>
                                <div className="relative">
                                    <TgInput
                                        type="email"
                                        id="login-email"
                                        autoComplete="email"
                                        name="email"
                                        onFocus={() => setTyping("email")}
                                        onBlur={() => setTyping(null)}
                                        value={form.email}
                                        onChange={handleChange}
                                        placeholder="you@srcc.example"
                                        className="block w-full text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
                                        required
                                    />
                                    {form.email.includes("@") && (
                                        <Check size={16} className="absolute right-3 top-3 text-emerald-600" />
                                    )}
                                </div>
                            </div>

                            {mode === "login" && (
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label htmlFor="login-password" className="block text-sm font-medium text-neutral-700 dark:text-slate-300">
                                            Password
                                        </label>
                                        <button
                                            type="button"
                                            onClick={switchToForgotPassword}
                                            className="text-xs font-normal text-neutral-500 dark:text-slate-400 hover:text-neutral-800 dark:hover:text-white transition-colors"
                                        >
                                            Forgot password?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <TgInput
                                            type={showPassword ? "text" : "password"}
                                            id="login-password"
                                            autoComplete="current-password"
                                            name="password"
                                            onFocus={() => setTyping("password")}
                                            onBlur={() => setTyping(null)}
                                            value={form.password}
                                            onChange={handleChange}
                                            placeholder="••••••••••••"
                                            className="block w-full pr-10 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
                                            required
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            aria-label={showPassword ? "Hide password" : "Show password"}
                                            className="absolute right-3 top-2.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-slate-300"
                                        >
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </motion.div>
                    </AnimatePresence>

                    {mode === "login" && (
                        <div className="flex flex-col gap-2.5">
                            {/* Checkbox and its label are siblings (id/htmlFor), never
                                nested - Checkbox's own hit-box already fires a
                                programmatic click on the hidden input (see
                                checkbox.tsx), so wrapping it in a <label> made the
                                browser's native label-forwarding fire a *second*
                                click on the same input and the two toggles cancelled
                                each other out. */}
                            <div className="flex items-center gap-2.5">
                                <Checkbox
                                    id="remember-me"
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMeChecked(e.target.checked)}
                                />
                                <label
                                    htmlFor="remember-me"
                                    className="text-sm text-neutral-600 dark:text-slate-300 cursor-pointer select-none"
                                >
                                    Remember me on this device
                                </label>
                            </div>
                            <div className="flex items-start gap-2.5">
                                <Checkbox
                                    id="agree-policy"
                                    className="mt-0.5"
                                    checked={agreedToPolicy}
                                    onChange={(e) => setAgreedToPolicy(e.target.checked)}
                                    required
                                />
                                <label
                                    htmlFor="agree-policy"
                                    className="text-sm text-neutral-600 dark:text-slate-300 cursor-pointer select-none"
                                >
                                    I agree to the{" "}
                                    <a
                                        href={`${landingUrl}/privacy`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-[#F87B1B] hover:underline"
                                    >
                                        Privacy Policy
                                    </a>{" "}
                                    and{" "}
                                    <a
                                        href={`${landingUrl}/terms`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-[#F87B1B] hover:underline"
                                    >
                                        Terms of Service
                                    </a>
                                </label>
                            </div>
                        </div>
                    )}

                    {turnstileSiteKey && (
                        <Turnstile
                            ref={turnstileRef}
                            siteKey={turnstileSiteKey}
                            className="w-full rounded-xl overflow-hidden border border-slate-200 dark:border-white/10"
                            options={{ theme: colorScheme === "dark" ? "dark" : "light", size: "flexible" }}
                            onSuccess={(token) => setCaptchaToken(token)}
                            onExpire={() => setCaptchaToken(null)}
                            onError={() => setCaptchaToken(null)}
                        />
                    )}

                    {error && (
                        <div role="alert" className="py-2.5 text-sm font-medium text-red-600 dark:text-red-400">
                            {error}
                        </div>
                    )}

                    <div className="pt-1">
                        <TgButton
                            type="submit"
                            disabled={loading || (mode === "login" && !agreedToPolicy)}
                            pending={loading}
                            variant="primary"
                            className="w-full !justify-center"
                        >
                            {loading ? (
                                <Loader2 size={16} className="animate-spin" />
                            ) : mode === "forgot-password" ? (
                                "Send reset link"
                            ) : (
                                "Sign in"
                            )}
                        </TgButton>
                    </div>

                    {mode === "forgot-password" && (
                        <button
                            type="button"
                            onClick={switchToLogin}
                            className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium text-neutral-500 dark:text-slate-400 hover:text-neutral-800 dark:hover:text-white"
                        >
                            <ArrowLeft size={16} /> Back to login
                        </button>
                    )}

                    {mode === "login" && existingEmail && existingRoles?.includes(role) && (
                        <button
                            type="button"
                            onClick={() => router.push(`/auth/callback?selected_role=${role}`)}
                            className="w-full text-center text-sm font-semibold text-[#F87B1B] hover:underline"
                        >
                            Continue as {existingEmail}
                        </button>
                    )}
                </motion.form>
            )}
            </AnimatePresence>
        </motion.div>
    );
}
