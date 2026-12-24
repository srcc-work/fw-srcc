"use client";

import { useEffect, useState } from "react";
import { GoTrueClient } from "@supabase/gotrue-js";
import { motion } from "motion/react";
import { Check, ErrorCircle, Locked3, Eye, EyeDisabled } from "@tailgrids/icons";
import { TwoStepForm, needsTwoStep } from "@/components/TwoStepForm";
import { cookieAuthStorage, clearLegacyLocalStorageAuth } from "@/lib/cookieAuthStorage";
import { Input as TgInput } from "@/components/tailgrids/core/input";
import { Button as TgButton } from "@/components/tailgrids/core/button";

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

function PasswordField({ placeholder, value, onChange }: { placeholder: string; value: string; onChange: (v: string) => void }) {
    const [show, setShow] = useState(false);
    return (
        <div className="relative">
            <TgInput
                type={show ? "text" : "password"}
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                required
                className="w-full h-11 pr-10 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
            <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
            >
                {show ? <EyeDisabled size={16} /> : <Eye size={16} />}
            </button>
        </div>
    );
}

export default function ResetPasswordPage() {
    const [ready, setReady] = useState(false);
    // The email link proves only the mailbox. With two-step on, the code is needed too.
    const [needsCode, setNeedsCode] = useState(false);
    useEffect(() => {
        if (ready) needsTwoStep(supabase).then(setNeedsCode).catch(() => {});
    }, [ready]);
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    // A dead link (already used, expired, or the recipient double-clicked an
    // old email) never fires PASSWORD_RECOVERY/SIGNED_IN -- Supabase instead
    // appends #error=...&error_code=...&error_description=... to this same
    // URL and leaves it at that. Without checking for it, `ready` just stays
    // false forever and the page sits on "Verifying your reset link..."
    // indefinitely with no indication anything went wrong.
    const [linkError, setLinkError] = useState<string | null>(null);

    useEffect(() => {
        const hashParams = new URLSearchParams(window.location.hash.slice(1));
        const errorDescription = hashParams.get("error_description");
        if (errorDescription) {
            setLinkError(errorDescription.replace(/\+/g, " "));
            return;
        }

        // onAuthStateChange fires PASSWORD_RECOVERY once the SDK has a real
        // session, however it got one (hash-parsed or verifyOtp below).
        const { data: { subscription } } = supabase.onAuthStateChange((event) => {
            if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
                setReady(true);
            }
        });

        // GoTrue's current mailer link format is `?token=...&type=recovery`
        // (a verify-endpoint link), not the older `#access_token=...` hash
        // fragment this page originally only checked for -- that combination
        // left the page stuck on "Verifying..." forever for every real
        // recovery email, since neither getSession() nor onAuthStateChange
        // had anything to find in the URL. Exchange it for a real session
        // explicitly when present.
        const queryParams = new URLSearchParams(window.location.search);
        const tokenHash = queryParams.get("token") || queryParams.get("token_hash");
        const otpType = queryParams.get("type");
        if (tokenHash && otpType === "recovery") {
            supabase.verifyOtp({ token_hash: tokenHash, type: "recovery" }).then(({ data, error }) => {
                if (error) {
                    setLinkError(error.message);
                    return;
                }
                if (data.session) setReady(true);
            });
            return () => subscription.unsubscribe();
        }

        supabase.getSession().then(({ data: { session } }) => {
            if (session) setReady(true);
        });

        return () => subscription.unsubscribe();
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (password.length < 8) {
            setError("Password must be at least 8 characters");
            return;
        }
        if (password !== confirmPassword) {
            setError("Passwords do not match");
            return;
        }

        setLoading(true);
        try {
            const { error: updateError } = await supabase.updateUser({ password });
            if (updateError) throw updateError;
            setDone(true);
            setTimeout(() => {
                window.location.href = "/";
            }, 2000);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const stepIndex = done ? 2 : ready ? 1 : 0;

    return (
        <div className="relative min-h-screen bg-[#F4F6FB] dark:bg-[#0A1836] flex flex-col items-center justify-center p-4 overflow-hidden">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 400 }}
            >
                <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm flex flex-col items-center gap-4 w-full">
                    {/* 3-step progress indicator. Completed and current steps need to
                        read differently -- painting both solid blue made "Set password"
                        look finished the instant the link was verified, before the user
                        had done anything on that step yet. */}
                    <div className="flex items-center gap-1.5 justify-center w-full">
                        {["Verify", "Set password", "Done"].map((label, i) => {
                            const state = done || i < stepIndex ? "done" : i === stepIndex ? "current" : "pending";
                            return (
                                <div
                                    key={label}
                                    style={{
                                        height: 4,
                                        flex: 1,
                                        borderRadius: 999,
                                        backgroundColor:
                                            state === "done"
                                                ? "#11224E"
                                                : state === "current"
                                                    ? "#F87B1B"
                                                    : "#E2E8F0",
                                        transition: "background-color 200ms ease",
                                    }}
                                    aria-hidden
                                />
                            );
                        })}
                    </div>

                    {linkError && !done && (
                        <>
                            <div className="w-12 h-12 rounded-full bg-red-600 flex items-center justify-center text-white">
                                <ErrorCircle size={24} />
                            </div>
                            <div className="w-full text-center">
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Link expired</h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                    {linkError}
                                </p>
                            </div>
                            <TgButton
                                type="button"
                                onPress={() => { window.location.href = "/"; }}
                                variant="primary"
                                className="mt-1 w-full !justify-center"
                            >
                                Back to login
                            </TgButton>
                        </>
                    )}

                    {!linkError && !ready && !done && (
                        <>
                            <span className="w-8 h-8 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#11224E] dark:border-t-[#F87B1B] animate-spin inline-block" />
                            <p className="text-center font-medium text-slate-700 dark:text-slate-300">
                                Verifying your reset link...
                            </p>
                        </>
                    )}

                    {!linkError && ready && needsCode && !done && (
                        <TwoStepForm auth={supabase} onDone={() => setNeedsCode(false)} onCancel={() => { window.location.href = "/"; }} />
                    )}

                    {!linkError && ready && !needsCode && !done && (
                        <>
                            <div className="w-12 h-12 rounded-full bg-[#11224E] flex items-center justify-center text-white">
                                <Locked3 size={24} />
                            </div>
                            <div className="w-full text-center">
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Choose a new password</h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                    Pick something you haven&apos;t used before.
                                </p>
                            </div>
                            <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
                                <div>
                                    <PasswordField placeholder="New password" value={password} onChange={setPassword} />
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                        Minimum 8 characters
                                    </p>
                                </div>
                                <PasswordField placeholder="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} />
                                {error && (
                                    <div className="flex items-start gap-2 rounded-md p-3 text-sm bg-red-50 dark:bg-red-900/20 text-slate-800 dark:text-slate-100">
                                        <ErrorCircle size={16} className="shrink-0 mt-0.5" />
                                        {error}
                                    </div>
                                )}
                                <TgButton
                                    type="submit"
                                    disabled={loading}
                                    pending={loading}
                                    variant="primary"
                                    className="mt-1 w-full !justify-center"
                                >
                                    {loading && <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin inline-block" />}
                                    Update password
                                </TgButton>
                            </form>
                        </>
                    )}

                    {done && (
                        <>
                            <div className="w-14 h-14 rounded-full bg-emerald-600 flex items-center justify-center">
                                <Check size={28} className="text-white" />
                            </div>
                            <div className="text-center">
                                <p className="font-semibold text-slate-900 dark:text-white">Password updated</p>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                    Redirecting you to login...
                                </p>
                            </div>
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    );
}
