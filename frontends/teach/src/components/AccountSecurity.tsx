"use client";
// Identical in teach, class and admin: change all three.
import { useScreen } from "@/hooks/useScreen";
import { useCallback, useEffect, useState } from "react";
import { GoTrueClient } from "@supabase/gotrue-js";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { apiFetch, supabase } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

type Session = { access_token?: string; user?: { email?: string } } | null;
const MIN_PASSWORD = 8;

/** Signs in on the side, without touching this browser's session, to prove the person knows the current password. */
async function currentPasswordProblem(email: string, password: string): Promise<string | null> {
    const key = process.env.NEXT_PUBLIC_GOTRUE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
    const side = new GoTrueClient({
        url: (process.env.NEXT_PUBLIC_GOTRUE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) + "/auth/v1",
        headers: { Authorization: `Bearer ${key}`, apikey: key }, storageKey: "password-check", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
    });
    const { error } = await side.signInWithPassword({ email, password });
    if (!error) { await side.signOut({ scope: "local" }).catch(() => {}); return null; }
    if (/captcha/i.test(`${error.code} ${error.message}`)) return "This cannot be checked here. Use the email link instead.";
    return error.code === "invalid_credentials" || /invalid login/i.test(error.message) ? "The current password is not correct." : error.message;
}

function PasswordModal({ email, token, onClose }: { email: string; token: string; onClose: () => void }) {
    const notifications = useNotifications();
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [again, setAgain] = useState("");
    const [error, setError] = useState<{ field: "current" | "next" | "again"; text: string } | null>(null);
    const [busy, setBusy] = useState<"save" | "link" | null>(null);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        if (next.length < MIN_PASSWORD) return setError({ field: "next", text: `Use at least ${MIN_PASSWORD} characters.` });
        if (next === current) return setError({ field: "next", text: "Choose a password you are not using now." });
        if (next !== again) return setError({ field: "again", text: "The two passwords do not match." });
        setError(null);
        setBusy("save");
        try {
            const problem = await currentPasswordProblem(email, current);
            if (problem) return setError({ field: "current", text: problem });
            const { error: failed } = await supabase.updateUser({ password: next, current_password: current });
            if (failed) return setError({ field: "next", text: failed.message });
            // Anyone still signed in elsewhere with the old password is signed out.
            await supabase.signOut({ scope: "others" }).catch(() => {});
            notifications.show({ color: "teal", message: "Password changed. Other devices have been signed out." });
            onClose();
        } catch {
            setError({ field: "current", text: "Could not reach the server. Please try again." });
        } finally { setBusy(null); }
    };
    const sendLink = async () => {
        setBusy("link");
        try {
            await apiFetch("/auth/forgot-password", token, { method: "POST", body: JSON.stringify({ email }) });
            notifications.show({ color: "teal", message: `A reset link was sent to ${email}.` });
            onClose();
        } catch (err: any) { notifications.show({ color: "red", message: err.message || "Could not send the link." }); } finally { setBusy(null); }
    };
    const at = (field: string) => (error?.field === field ? error.text : undefined);
    return (
        <Modal opened onClose={onClose} title="Change password" size="sm">
            <form onSubmit={save} className="flex flex-col gap-4">
                <TextInput type="password" label="Current password" value={current} onChange={setCurrent} error={at("current")} />
                <TextInput type="password" label="New password" description={`At least ${MIN_PASSWORD} characters`} value={next} onChange={setNext} error={at("next")} />
                <TextInput type="password" label="New password again" value={again} onChange={setAgain} error={at("again")} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button type="button" variant="subtle" size="sm" loading={busy === "link"} disabled={!!busy} onClick={sendLink}>Email me a reset link</Button>
                    <Button type="submit" loading={busy === "save"} disabled={!!busy || !current || !next || !again}>Change password</Button>
                </div>
            </form>
        </Modal>
    );
}

type Setup = { id: string; qr: string; secret: string };

function TwoStepModal({ activeId, onClose, onChanged }: { activeId: string | null; onClose: () => void; onChanged: () => Promise<void> }) {
    const notifications = useNotifications();
    const [setup, setSetup] = useState<Setup | null>(null);
    const [code, setCode] = useState("");
    const [error, setError] = useState<string | undefined>();
    const [busy, setBusy] = useState(false);
    const turningOff = !!activeId;

    useEffect(() => {
        if (turningOff) return;
        let live = true;
        (async () => {
            // An abandoned earlier attempt would block a new one.
            const { data: old } = await supabase.mfa.listFactors();
            for (const f of old?.all ?? []) if (f.status === "unverified") await supabase.mfa.unenroll({ factorId: f.id });
            if (!live) return;
            const { data, error: failed } = await supabase.mfa.enroll({ factorType: "totp", issuer: "SRCC", friendlyName: `App ${Date.now()}` });
            if (!live) { if (data) await supabase.mfa.unenroll({ factorId: data.id }); return; }
            if (failed) setError(failed.message); else setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
        })().catch(() => { if (live) setError("Could not start. Please close this and try again."); });
        return () => { live = false; };
    }, [turningOff]);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        const factorId = activeId ?? setup?.id;
        if (!factorId || busy) return;
        setBusy(true);
        setError(undefined);
        try {
            const { error: wrong } = await supabase.mfa.challengeAndVerify({ factorId, code });
            if (wrong) return setError(wrong.code === "mfa_verification_failed" ? "That code is not right. Enter the newest code from the app." : wrong.message);
            if (turningOff) {
                const { error: failed } = await supabase.mfa.unenroll({ factorId });
                if (failed) return setError(failed.message);
                await supabase.refreshSession();
            }
            await onChanged();
            notifications.show({ color: "teal", message: turningOff ? "Two-step sign-in is off." : "Two-step sign-in is on." });
            onClose();
        } catch { setError("Could not reach the server. Please try again."); } finally { setBusy(false); }
    };
    return (
        <Modal opened onClose={onClose} title={turningOff ? "Turn off two-step sign-in" : "Turn on two-step sign-in"} size="sm">
            <form onSubmit={submit} className="flex flex-col gap-4">
                {!turningOff && (
                    <>
                        <p className="text-sm">Scan this with an authenticator app such as Google Authenticator. You will need a code from it each time you sign in.</p>
                        <div className="flex min-h-[180px] items-center justify-center">
                            {/* White behind the code so that phones can read it in dark mode. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {setup ? <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} className="rounded-lg bg-white p-2" /> : !error && <p className="text-sm text-[var(--text-muted)]">Preparing...</p>}
                        </div>
                        {setup && <p className="text-xs text-[var(--text-muted)]">Cannot scan? Type this key into the app: <span className="break-all font-mono font-semibold">{setup.secret}</span></p>}
                    </>
                )}
                <TextInput label="6-digit code from the app" value={code} onChange={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))} error={error} />
                {!turningOff && <p className="text-xs text-[var(--text-muted)]">If you lose your phone, the office can turn this off for you.</p>}
                <div className="screen-actions">
                    <Button type="button" variant="outline" color="gray" onClick={onClose}>Cancel</Button>
                    <Button type="submit" color={turningOff ? "red" : undefined} loading={busy} disabled={code.length !== 6 || (!turningOff && !setup)}>{turningOff ? "Turn off" : "Turn on"}</Button>
                </div>
            </form>
        </Modal>
    );
}

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
    return (
        <li className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
                <p className="text-sm font-medium">{title}</p>
                <p className="text-xs text-[var(--text-muted)]">{hint}</p>
            </div>
            <div className="shrink-0">{children}</div>
        </li>
    );
}

export function AccountSecurity({ session }: { session: Session }) {
    const [open, setOpen] = useScreen<"password" | "twoStep" | null>("security", null, (id) => (id === "password" || id === "twoStep" ? id : null));
    // undefined = not known yet, null = off
    const [factorId, setFactorId] = useState<string | null | undefined>(undefined);
    const load = useCallback(async () => {
        const { data, error } = await supabase.mfa.listFactors();
        if (!error) setFactorId(data.totp[0]?.id ?? null);
    }, []);
    useEffect(() => { load().catch(() => {}); }, [load]);
    return (
        <>
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                <Row title="Password" hint="Changing it signs out your other devices.">
                    <Button variant="outline" size="sm" disabled={!session?.user?.email} onClick={() => setOpen("password")}>Change</Button>
                </Row>
                <Row title="Two-step sign-in" hint={factorId === undefined ? "Checking..." : factorId ? "On. A code from your phone is needed to sign in." : "Off. Add a code from your phone to your password."}>
                    <Button variant="outline" size="sm" color={factorId ? "red" : undefined} disabled={factorId === undefined} onClick={() => setOpen("twoStep")}>{factorId ? "Turn off" : "Turn on"}</Button>
                </Row>
            </ul>
            {open === "password" && <PasswordModal email={session?.user?.email ?? ""} token={session?.access_token ?? ""} onClose={() => setOpen(null)} />}
            {open === "twoStep" && <TwoStepModal activeId={factorId ?? null} onClose={() => setOpen(null)} onChanged={load} />}
        </>
    );
}
