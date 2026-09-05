"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
    IconUser,
    IconLayoutGrid,
    IconShield,
    IconUsers,
    IconCheck,
    IconEye,
    IconEyeOff,
    IconLoader2,
    IconArrowLeft,
    IconMailCheck,
    IconShieldLock,
    IconLock,
    IconEyeCheck,
    IconFileShredder,
} from "@tabler/icons-react";
const User = (p: any) => <IconUser {...p} />;
const LayoutGrid = (p: any) => <IconLayoutGrid {...p} />;
const Shield = (p: any) => <IconShield {...p} />;
const Users = (p: any) => <IconUsers {...p} />;
const Check = (p: any) => <IconCheck {...p} />;
const Eye = (p: any) => <IconEye {...p} />;
const EyeOff = (p: any) => <IconEyeOff {...p} />;
const Loader2 = (p: any) => <IconLoader2 {...p} />;
const ArrowLeft = (p: any) => <IconArrowLeft {...p} />;
const MailCheck = (p: any) => <IconMailCheck {...p} />;
const ShieldLock = (p: any) => <IconShieldLock {...p} />;
const Lock = (p: any) => <IconLock {...p} />;
const EyeCheck = (p: any) => <IconEyeCheck {...p} />;
const FileShredder = (p: any) => <IconFileShredder {...p} />;

const ADMIN_NOTICES = [
    { icon: Lock, text: "Access is restricted to pre-approved Google accounts only." },
    { icon: EyeCheck, text: "Every admin session is logged and monitored." },
    { icon: FileShredder, text: "No email/password login exists for admin accounts." },
];
import { GoTrueClient } from "@supabase/gotrue-js";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { cookieAuthStorage, clearLegacyLocalStorageAuth } from "@/lib/cookieAuthStorage";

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

const landingUrl = process.env.NEXT_PUBLIC_LANDING_URL || "http://localhost:3010";

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined") {
        const hostname = window.location.hostname;
        if (hostname === "localhost" || hostname === "127.0.0.1") return `http://${hostname}:3001`;
        // See the matching fix in auth/callback/page.tsx — this was missing the
        // production fallback entirely, so the pre-warm ping below silently hit
        // localhost:3001 and failed on every real login, never actually warming
        // anything up.
        return "https://api.flextudy.in";
    }
    return "http://localhost:3001";
};

import { useRouter } from "next/navigation";

export default function AuthForm() {
    const router = useRouter();
    const [mode, setMode] = useState<"login" | "forgot-password">("login");
    const [role, setRole] = useState<
        "STUDENT" | "TEACHER" | "ADMIN" | "PARENT"
    >("STUDENT");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [resetSent, setResetSent] = useState(false);
    const [adminAck, setAdminAck] = useState(false);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const turnstileRef = useRef<TurnstileInstance>(null);
    const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

    // Powers the "Continue as ..." shortcut below — only shown when a session
    // already exists AND that account actually has a DB row for the currently
    // selected role tab (never for ADMIN, which has no password login at all).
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
                // Silent — this only powers an optional shortcut button, never blocks login.
            }
        });
    }, []);

    const [form, setForm] = useState({
        email: "",
        password: "",
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const selectRole = (r: "STUDENT" | "TEACHER" | "ADMIN" | "PARENT") => {
        setRole(r);
        setError(null);
        setResetSent(false);
        setAdminAck(false);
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

    const handleGoogleAuth = async () => {
        setError(null);
        // Supabase's OAuth redirect may drop query params, so stash the intended
        // role (always ADMIN here) for callback/page.tsx to read back.
        if (typeof window !== "undefined") {
            localStorage.setItem("fslms_selected_role", "ADMIN");
        }
        const redirectTo =
            process.env.NEXT_PUBLIC_AUTH_CALLBACK_URL ||
            `${window.location.origin}/auth/callback`;

        const { error: oauthError } = await supabase.signInWithOAuth({
            provider: "google",
            options: {
                redirectTo,
                queryParams: {
                    access_type: "offline",
                    prompt: "consent",
                },
            },
        });

        if (oauthError) setError(oauthError.message);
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

            const { error: signInError } =
                await supabase.signInWithPassword({
                    email: form.email,
                    password: form.password,
                    options: { captchaToken: captchaToken || undefined },
                });
            if (signInError) throw signInError;

            const {
                data: { session },
            } = await supabase.getSession();
            if (session) {
                router.push(`/auth/callback?selected_role=${role}#access_token=${session.access_token}&refresh_token=${session.refresh_token}`);
            } else {
                throw new Error("Session could not be established");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
            // Turnstile tokens are single-use — always get a fresh one for the next attempt.
            turnstileRef.current?.reset();
            setCaptchaToken(null);
        }
    };

    const isAdmin = role === "ADMIN";

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="flex flex-col w-full max-w-[680px] bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden relative z-10"
        >
            <div className="p-8 sm:p-10 flex flex-col justify-center min-h-[560px]">
                <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-100 mb-2 h-9">
                    <AnimatePresence mode="wait">
                        <motion.span
                            key={isAdmin ? "admin" : mode}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.15 }}
                            className="block"
                        >
                            {isAdmin && "Admin sign in"}
                            {!isAdmin && mode === "login" && "Welcome back"}
                            {!isAdmin &&
                                mode === "forgot-password" &&
                                "Reset your password"}
                        </motion.span>
                    </AnimatePresence>
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                    {isAdmin
                        ? "Admin access is Google-only, and restricted to authorized accounts."
                        : mode === "login"
                          ? "Log in to access your Flextudy dashboard."
                          : "Enter the email on your account and we'll send you a link to reset your password."}
                </p>

                {mode === "login" && (
                    <div className="flex gap-2 mb-6 p-1 bg-slate-50 dark:bg-slate-800/50 rounded-2xl overflow-x-auto no-scrollbar border border-slate-100 dark:border-slate-700">
                        {[
                            { id: "STUDENT", label: "Student", icon: User },
                            { id: "TEACHER", label: "Teacher", icon: LayoutGrid },
                            { id: "PARENT", label: "Parent", icon: Users },
                            { id: "ADMIN", label: "Admin", icon: Shield },
                        ].map((r) => {
                            const isSelected = role === r.id;
                            const Icon = r.icon;
                            return (
                                <button
                                    key={r.id}
                                    type="button"
                                    onClick={() => selectRole(r.id as any)}
                                    className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all min-w-max flex-1 ${
                                        isSelected
                                            ? "bg-sky-50 dark:bg-[#0369A1]/20 text-[#0369A1] dark:text-[#38BDF8]"
                                            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                                    }`}
                                >
                                    <Icon
                                        size={18}
                                        className={
                                            isSelected
                                                ? "text-[#0369A1] dark:text-[#38BDF8]"
                                                : "text-slate-400 dark:text-slate-500"
                                        }
                                    />
                                    {r.label}
                                </button>
                            );
                        })}
                    </div>
                )}

                {isAdmin ? (
                    <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="flex flex-col gap-5"
                    >
                        <div className="flex items-center gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700">
                            <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-[#0369A1]/20 flex items-center justify-center shrink-0">
                                <ShieldLock size={22} className="text-[#0369A1] dark:text-[#38BDF8]" />
                            </div>
                            <p className="text-sm text-slate-600 dark:text-slate-300">
                                This portal manages the entire Flextudy platform. Access is
                                limited to accounts explicitly added by an existing administrator.
                            </p>
                        </div>

                        <ul className="flex flex-col gap-3">
                            {ADMIN_NOTICES.map((n, i) => (
                                <li
                                    key={i}
                                    className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400"
                                >
                                    <n.icon
                                        size={18}
                                        className="text-slate-400 dark:text-slate-500 mt-0.5 shrink-0"
                                    />
                                    {n.text}
                                </li>
                            ))}
                        </ul>

                        <label className="flex items-start gap-2.5 text-sm text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={adminAck}
                                onChange={(e) => setAdminAck(e.target.checked)}
                                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1] shrink-0"
                            />
                            I acknowledge this portal is for authorized Flextudy
                            administrators only, and my access may be logged and audited.
                        </label>

                        {error && (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="p-3 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100"
                            >
                                {error}
                            </motion.div>
                        )}

                        <button
                            type="button"
                            onClick={handleGoogleAuth}
                            disabled={!adminAck}
                            className="w-full flex items-center justify-center gap-3 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all font-medium text-slate-700 dark:text-slate-200 text-sm shadow-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white dark:disabled:hover:bg-slate-800"
                        >
                            <svg width="18" height="18" viewBox="0 0 24 24">
                                <path
                                    fill="#4285F4"
                                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                />
                                <path
                                    fill="#34A853"
                                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                />
                                <path
                                    fill="#FBBC05"
                                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                />
                                <path
                                    fill="#EA4335"
                                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                />
                            </svg>
                            Continue with Google
                        </button>

                        <p className="text-xs text-center text-slate-400 dark:text-slate-500">
                            Not an admin?{" "}
                            <button
                                type="button"
                                onClick={() => selectRole("STUDENT")}
                                className="font-semibold text-slate-500 dark:text-slate-400 hover:underline"
                            >
                                Go back to regular login
                            </button>
                        </p>
                    </motion.div>
                ) : mode === "forgot-password" && resetSent ? (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex flex-col items-center text-center gap-3 py-8"
                    >
                        <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
                            <MailCheck size={28} className="text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                            Check your inbox
                        </p>
                        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-[380px]">
                            We&apos;ve sent a password reset link to{" "}
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                                {form.email}
                            </span>
                            . Follow the link to choose a new password.
                        </p>
                        <button
                            type="button"
                            onClick={switchToLogin}
                            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                        >
                            <ArrowLeft size={16} /> Back to login
                        </button>
                    </motion.div>
                ) : (
                    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                        <AnimatePresence mode="wait" initial={false}>
                            <motion.div
                                key={mode}
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -10 }}
                                transition={{ duration: 0.2 }}
                                className="flex flex-col gap-4"
                            >
                                <div className="flex flex-col gap-1.5">
                                    <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                        Email
                                    </label>
                                    <div className="relative">
                                        <input
                                            type="email"
                                            name="email"
                                            value={form.email}
                                            onChange={handleChange}
                                            placeholder="name@example.com"
                                            className="w-full pl-4 pr-10 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all text-sm text-slate-900 dark:text-slate-100"
                                            required
                                        />
                                        {form.email.includes("@") && (
                                            <Check
                                                size={18}
                                                className="absolute right-3 top-3.5 text-green-500"
                                            />
                                        )}
                                    </div>
                                </div>

                                {mode === "login" && (
                                    <div className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between">
                                            <label className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                Password
                                            </label>
                                            <button
                                                type="button"
                                                onClick={switchToForgotPassword}
                                                className="text-xs font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline"
                                            >
                                                Forgot password?
                                            </button>
                                        </div>
                                        <div className="relative">
                                            <input
                                                type={
                                                    showPassword
                                                        ? "text"
                                                        : "password"
                                                }
                                                name="password"
                                                value={form.password}
                                                onChange={handleChange}
                                                placeholder="••••••••"
                                                className="w-full pl-4 pr-10 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all text-sm text-slate-900 dark:text-slate-100 tracking-widest"
                                                required
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setShowPassword(
                                                        !showPassword,
                                                    )
                                                }
                                                className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600"
                                            >
                                                {showPassword ? (
                                                    <EyeOff size={18} />
                                                ) : (
                                                    <Eye size={18} />
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </motion.div>
                        </AnimatePresence>

                        {turnstileSiteKey && (
                            <Turnstile
                                ref={turnstileRef}
                                siteKey={turnstileSiteKey}
                                onSuccess={(token) => setCaptchaToken(token)}
                                onExpire={() => setCaptchaToken(null)}
                                onError={() => setCaptchaToken(null)}
                            />
                        )}

                        {error && (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="p-3 bg-red-50 text-red-600 rounded-xl text-sm border border-red-100"
                            >
                                {error}
                            </motion.div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-[#0369A1] hover:bg-[#025b8a] text-white font-medium py-3 rounded-xl transition-all shadow-sm shadow-sky-200 disabled:opacity-70 mt-1 flex items-center justify-center"
                        >
                            {loading ? (
                                <Loader2 size={18} className="animate-spin" />
                            ) : mode === "forgot-password" ? (
                                "Send reset link"
                            ) : (
                                "Log in"
                            )}
                        </button>

                        {mode === "forgot-password" && (
                            <button
                                type="button"
                                onClick={switchToLogin}
                                className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                                <ArrowLeft size={16} /> Back to login
                            </button>
                        )}

                        {mode === "login" && existingEmail && existingRoles?.includes(role) && (
                            <button
                                type="button"
                                onClick={() => {
                                    router.push(`/auth/callback?selected_role=${role}`);
                                }}
                                className="w-full text-center text-sm font-semibold text-[#0369A1] dark:text-[#38BDF8] hover:underline py-1"
                            >
                                Continue as {existingEmail}
                            </button>
                        )}
                    </form>
                )}

                {!isAdmin && mode === "login" && (
                    <div className="text-center mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
                        New to Flextudy?{" "}
                        <a
                            href={landingUrl}
                            className="font-semibold text-slate-900 dark:text-slate-100 hover:underline"
                        >
                            Book a free demo
                        </a>{" "}
                        to get started.
                    </div>
                )}
            </div>
        </motion.div>
    );
}
