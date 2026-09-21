"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";

export interface CaptchaFieldHandle {
    reset: () => void;
}

// Same pattern as frontends/login's AuthForm.tsx: gated entirely behind
// NEXT_PUBLIC_TURNSTILE_SITE_KEY (renders nothing, skips the check, when
// unset) so public forms keep working before Cloudflare keys are wired up.
export const CaptchaField = forwardRef<CaptchaFieldHandle, { onToken: (token: string | null) => void }>(
    function CaptchaField({ onToken }, ref) {
        const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
        const widgetRef = useRef<TurnstileInstance>(null);

        useImperativeHandle(ref, () => ({
            reset: () => widgetRef.current?.reset(),
        }));

        if (!siteKey) return null;

        return (
            <Turnstile
                ref={widgetRef}
                siteKey={siteKey}
                className="w-full rounded-xl overflow-hidden border border-slate-200"
                options={{ theme: "light", size: "flexible" }}
                onSuccess={(token) => onToken(token)}
                onExpire={() => onToken(null)}
                onError={() => onToken(null)}
            />
        );
    }
);
