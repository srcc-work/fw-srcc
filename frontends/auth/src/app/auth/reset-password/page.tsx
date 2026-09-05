"use client";

import { useEffect, useState } from "react";
import { GoTrueClient } from "@supabase/gotrue-js";
import { motion } from "motion/react";
import { PasswordInput, Button, Alert, Title, Text, Paper, Loader, ThemeIcon, Group, Stack } from "@mantine/core";
import { IconCheck, IconAlertCircle, IconLockPassword } from "@tabler/icons-react";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";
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

export default function ResetPasswordPage() {
    const [ready, setReady] = useState(false);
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

        if (password.length < 6) {
            setError("Password must be at least 6 characters");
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

    return (
        <div className="relative min-h-screen bg-[#f3f7fb] dark:bg-slate-950 flex flex-col items-center justify-center p-4 overflow-hidden">
            <GradientMesh variant="subtle" />
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 400 }}
            >
                <Paper
                    radius="xl"
                    p="xl"
                    withBorder
                    className="bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800"
                >
                    {/* Mantine's Paper CSS sets its own `display: block`, which won the
                        cascade over Tailwind's `flex flex-col` utility classes here
                        (equal specificity, Mantine's stylesheet loads after Tailwind's
                        in this bundle) -- children were stacking via normal block flow,
                        not flex, so a negative margin meant to tighten flex-gap spacing
                        instead dragged the next sibling fully on top of this one.
                        Stack owns its own flex layout via inline styles, so it can't
                        lose that fight regardless of CSS load order. */}
                    <Stack align="center" gap="md" w="100%">
                    {/* 3-step progress indicator. Completed and current steps need to
                        read differently -- painting both solid blue made "Set password"
                        look finished the instant the link was verified, before the user
                        had done anything on that step yet. */}
                    <Group gap={6} justify="center" w="100%">
                        {["Verify", "Set password", "Done"].map((label, i) => {
                            const stepIndex = done ? 2 : ready ? 1 : 0;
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
                                                ? "var(--mantine-color-ocean-6)"
                                                : state === "current"
                                                    ? "var(--mantine-color-ocean-3)"
                                                    : "var(--mantine-color-gray-3)",
                                        transition: "background-color 200ms ease",
                                    }}
                                    aria-hidden
                                />
                            );
                        })}
                    </Group>

                    {linkError && !done && (
                        <>
                            <ThemeIcon size={48} radius="xl" color="red" variant="light">
                                <IconAlertCircle size={24} />
                            </ThemeIcon>
                            <div style={{ width: "100%", textAlign: "center" }}>
                                <Title order={3}>Link expired</Title>
                                <Text size="sm" c="dimmed" mt={2}>
                                    {linkError}
                                </Text>
                            </div>
                            <Button
                                component="a"
                                href="/"
                                color="ocean"
                                radius="md"
                                fullWidth
                                mt={4}
                            >
                                Back to login
                            </Button>
                        </>
                    )}

                    {!linkError && !ready && !done && (
                        <>
                            <Loader color="ocean" size={32} />
                            <Text ta="center" fw={500}>
                                Verifying your reset link...
                            </Text>
                        </>
                    )}

                    {!linkError && ready && !done && (
                        <>
                            <ThemeIcon size={48} radius="xl" color="ocean" variant="light">
                                <IconLockPassword size={24} />
                            </ThemeIcon>
                            <div style={{ width: "100%", textAlign: "center" }}>
                                <Title order={3}>Choose a new password</Title>
                                <Text size="sm" c="dimmed" mt={2}>
                                    Pick something you haven&apos;t used before.
                                </Text>
                            </div>
                            <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3">
                                <div>
                                    <PasswordInput
                                        placeholder="New password"
                                        value={password}
                                        onChange={(e) => setPassword(e.currentTarget.value)}
                                        radius="md"
                                        required
                                    />
                                    <Text size="xs" c="dimmed" mt={4}>
                                        Minimum 6 characters
                                    </Text>
                                </div>
                                <PasswordInput
                                    placeholder="Confirm new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.currentTarget.value)}
                                    radius="md"
                                    required
                                />
                                {error && (
                                    <Alert
                                        color="red"
                                        radius="md"
                                        icon={<IconAlertCircle size={16} />}
                                    >
                                        {error}
                                    </Alert>
                                )}
                                <Button
                                    type="submit"
                                    color="ocean"
                                    radius="md"
                                    loading={loading}
                                    fullWidth
                                    mt={4}
                                >
                                    Update password
                                </Button>
                            </form>
                        </>
                    )}

                    {done && (
                        <>
                            <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
                                <IconCheck size={28} className="text-emerald-600 dark:text-emerald-400" />
                            </div>
                            <div style={{ textAlign: "center" }}>
                                <Text fw={600}>Password updated</Text>
                                <Text size="sm" c="dimmed" mt={2}>
                                    Redirecting you to login...
                                </Text>
                            </div>
                        </>
                    )}
                    </Stack>
                </Paper>
            </motion.div>
        </div>
    );
}
