"use client";

import { useRef, useState } from "react";
import { Send1, CheckCircle1 } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Button } from "@/components/ui/Button";
import { CaptchaField, type CaptchaFieldHandle } from "@/components/ui/CaptchaField";
import { getApiBaseUrl } from "@/lib/siteContent";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_APPLY_FORM, DEFAULT_APPLY_DEF } from "@/lib/pageConfig";
import { activeFields, emptyValues, serializeAnswers, validateValues, type FormValues } from "@/lib/formEngine";
import { DynamicFields } from "@/components/landing/forms/DynamicFields";

export function ApplyForm() {
    const cfg = useLandingConfig("forms", "apply", DEFAULT_APPLY_FORM);
    const def = useLandingConfig("formdef", "apply", DEFAULT_APPLY_DEF);
    const [values, setValues] = useState<FormValues>(() => emptyValues(def.fields));
    const [consent, setConsent] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        const problem = validateValues(def, values, consent);
        if (problem) {
            setErrorMsg(problem);
            return;
        }
        if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
            setErrorMsg("Please complete the captcha.");
            return;
        }
        setSubmitting(true);
        try {
            const base = getApiBaseUrl();
            const resume = values.resume instanceof File ? values.resume : null;
            let resumePath: string | null = null;
            if (resume) {
                const urlRes = await fetch(`${base}/public/teacher-applications/upload-url`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ fileName: resume.name }),
                });
                const urlData = await urlRes.json();
                if (!urlData.success) throw new Error(urlData.error || "Failed to prepare resume upload.");
                const putRes = await fetch(urlData.uploadUrl, { method: "PUT", body: resume });
                if (!putRes.ok) throw new Error("Failed to upload resume.");
                resumePath = urlData.path;
            }
            // Every enabled core field goes top-level under its own key (maps to
            // a real column, incl. any later-added ones like `state`); extras
            // travel only inside `answers`.
            const core: Record<string, unknown> = {};
            for (const f of activeFields(def)) {
                if (!f.core || f.type === "file") continue;
                const v = values[f.key];
                const empty = v == null || v === "" || (Array.isArray(v) && v.length === 0);
                core[f.key] = empty ? (f.type === "multiselect" ? [] : null) : f.type === "number" ? Number(v) : typeof v === "string" ? v.trim() : v;
            }
            const res = await fetch(`${base}/public/teacher-applications`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...core, resumePath, answers: serializeAnswers(def, values, consent), captchaToken }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || "Failed to submit application.");
            setSubmitted(true);
        } catch (err: any) {
            setErrorMsg(err.message || "Something went wrong. Please try again.");
        } finally {
            setSubmitting(false);
            captchaRef.current?.reset();
            setCaptchaToken(null);
        }
    };

    return (
        <SectionFrame
            id="form"
            index="01"
            label={cfg.eyebrow}
            title={cfg.title}
            intro={cfg.intro}
            aside={
                <ol className="border-t border-slate-300 text-sm">
                    {cfg.steps.map((t, i) => (
                        <li key={`${i}-${t}`} className="flex items-baseline gap-4 border-b border-slate-300 py-3 text-slate-700">
                            <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                            {t}
                        </li>
                    ))}
                </ol>
            }
        >
            <div className="rounded-lg border border-slate-300 bg-white p-6 md:p-8">
                {submitted ? (
                    <div className="flex items-start gap-3 rounded-md border border-emerald-100 bg-emerald-50 px-5 py-4 text-sm text-slate-800">
                        <CheckCircle1 className="w-5 h-5 shrink-0 mt-0.5" />
                        <span>{cfg.successMessage}</span>
                    </div>
                ) : (
                    <form className="space-y-4" onSubmit={submit}>
                        <DynamicFields
                            def={def}
                            values={values}
                            onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
                            consent={consent}
                            onConsentChange={setConsent}
                        />

                        <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />

                        {errorMsg && <p className="text-sm text-red-600 font-medium">{errorMsg}</p>}

                        <Button type="submit" size="lg" icon={<Send1 />} className="w-full" disabled={submitting}>
                            {submitting ? "Submitting..." : cfg.submitLabel}
                        </Button>
                    </form>
                )}
            </div>
        </SectionFrame>
    );
}
