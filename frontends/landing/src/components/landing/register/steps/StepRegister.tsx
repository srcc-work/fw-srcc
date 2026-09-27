"use client";
import { useRef, useState } from "react";
import { ArrowRight } from "@tailgrids/icons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CaptchaField, type CaptchaFieldHandle } from "@/components/ui/CaptchaField";
import { getApiBaseUrl } from "@/lib/siteContent";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_REGISTER_FORM, DEFAULT_REGISTER_DEF } from "@/lib/pageConfig";
import { activeFields, emptyValues, serializeAnswers, validateValues, type FormValues } from "@/lib/formEngine";
import { DynamicFields } from "@/components/landing/forms/DynamicFields";
import type { RegistrationState } from "../types";

export function StepRegister({ onRegistered }: { onRegistered: (r: RegistrationState) => void }) {
    const cfg = useLandingConfig("forms", "register", DEFAULT_REGISTER_FORM);
    const def = useLandingConfig("formdef", "register", DEFAULT_REGISTER_DEF);
    const [values, setValues] = useState<FormValues>(() => emptyValues(def.fields));
    const [consent, setConsent] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        const problem = validateValues(def, values, consent);
        if (problem) {
            setError(problem);
            return;
        }
        if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
            setError("Please complete the captcha.");
            return;
        }
        setSubmitting(true);
        try {
            const base = getApiBaseUrl();
            // Every enabled core field goes top-level under its own key (maps to
            // a real column, e.g. `state`); extras travel only inside `answers`.
            const core: Record<string, unknown> = {};
            for (const f of activeFields(def)) {
                if (!f.core) continue;
                const v = values[f.key];
                core[f.key] = typeof v === "string" ? v.trim() || null : v || null;
            }
            const res = await fetch(`${base}/public/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...core, answers: serializeAnswers(def, values, consent), captchaToken }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || "Registration failed.");
            onRegistered(data.registration);
        } catch (err: any) {
            setError(err.message || "Something went wrong. Please try again.");
        } finally {
            setSubmitting(false);
            captchaRef.current?.reset();
            setCaptchaToken(null);
        }
    };

    return (
        <Card padding="lg">
            <div className="border-b border-slate-100 pb-5 mb-6">
                <h2 className="text-2xl font-extrabold text-[#11224E]">{cfg.detailsTitle}</h2>
                <p className="text-sm text-slate-500 mt-1">{cfg.detailsSubtitle}</p>
            </div>
            <form className="space-y-4" onSubmit={submit}>
                <DynamicFields
                    def={def}
                    values={values}
                    onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
                    consent={consent}
                    onConsentChange={setConsent}
                />

                <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />

                {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

                <Button type="submit" size="lg" icon={<ArrowRight />} iconPosition="right" className="w-full" disabled={submitting}>
                    {submitting ? "Registering..." : cfg.submitLabel}
                </Button>
            </form>
        </Card>
    );
}
