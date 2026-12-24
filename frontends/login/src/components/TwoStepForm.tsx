"use client";
import { useState } from "react";
import type { GoTrueClient } from "@supabase/gotrue-js";
import { Input as TgInput } from "@/components/tailgrids/core/input";
import { Button as TgButton } from "@/components/tailgrids/core/button";

/** True when this account has two-step sign-in on and the code has not been entered yet. */
export async function needsTwoStep(auth: GoTrueClient): Promise<boolean> {
    const { data, error } = await auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

export function TwoStepForm({ auth, onDone, onCancel }: { auth: GoTrueClient; onDone: () => void; onCancel: () => void }) {
    const [code, setCode] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            const { data, error: failed } = await auth.mfa.listFactors();
            if (failed) throw failed;
            const factorId = data.totp[0]?.id;
            if (!factorId) throw new Error("Please sign in again.");
            const { error: wrong } = await auth.mfa.challengeAndVerify({ factorId, code });
            if (wrong) throw wrong.code === "mfa_verification_failed" ? new Error("That code is not right. Enter the newest code from the app.") : wrong;
            onDone();
        } catch (err: any) { setError(err.message); setBusy(false); }
    };
    return (
        <form onSubmit={submit} className="w-full space-y-4">
            <div>
                <label htmlFor="two-step-code" className="mb-2 block text-sm font-medium text-neutral-700 dark:text-slate-300">6-digit code from your authenticator app</label>
                <TgInput id="two-step-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus
                    className="block w-full text-lg tracking-[0.3em] dark:border-white/10 dark:bg-white/5 dark:text-white" />
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <TgButton type="submit" disabled={busy || code.length !== 6} pending={busy} variant="primary" className="w-full !justify-center">Continue</TgButton>
            <p className="text-xs text-neutral-500 dark:text-slate-400">Lost your phone? Ask the office to turn off two-step sign-in for you.</p>
            <button type="button" onClick={onCancel} className="w-full text-center text-sm font-medium text-neutral-500 hover:text-neutral-800 dark:text-slate-400 dark:hover:text-white">Back to login</button>
        </form>
    );
}
