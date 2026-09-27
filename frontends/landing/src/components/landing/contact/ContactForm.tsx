"use client";

import { useRef, useState } from "react";
import { Send1 } from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Button } from "@/components/ui/Button";
import { CaptchaField, type CaptchaFieldHandle } from "@/components/ui/CaptchaField";
import { useLandingConfig, useLandingSection } from "@/hooks/useSiteContent";
import { DEFAULT_CONTACT_FORM, DEFAULT_CONTACT_DEF } from "@/lib/pageConfig";
import { activeFields, emptyValues, serializeAnswers, textValue, validateValues, type FormValues } from "@/lib/formEngine";
import { getApiBaseUrl } from "@/lib/siteContent";
import { DynamicFields } from "@/components/landing/forms/DynamicFields";
import {
    Alert,
    AlertIndicator,
    AlertContent,
    AlertTitle,
    AlertDescription,
} from "@/components/tailgrids/core/alert";

interface EmergencyContact {
    label: string;
    value: string;
    href: string;
}

const DEFAULT_EMERGENCY: EmergencyContact[] = [
    { label: "Admissions helpline", value: "1800-200-7722", href: "tel:18002007722" },
    { label: "Front desk (Delhi campus)", value: "+91 11 4920 7722", href: "tel:+911149207722" },
    { label: "Student pastoral support", value: "pastoral@srcc.example", href: "mailto:pastoral@srcc.example" },
];

export function ContactForm() {
    const cfg = useLandingConfig("forms", "contact", DEFAULT_CONTACT_FORM);
    const def = useLandingConfig("formdef", "contact", DEFAULT_CONTACT_DEF);
    const emergency = useLandingSection("contact", "emergency-contacts", DEFAULT_EMERGENCY);
    const [values, setValues] = useState<FormValues>(() => emptyValues(def.fields));
    const [consent, setConsent] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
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
        // `subject` is a select: the stored value is the option id, the
        // enquiry list shows the human label.
        const subjectId = textValue(values, "subject");
        const subject = def.fields.find((f) => f.key === "subject")?.options?.find((o) => o.value === subjectId)?.label ?? subjectId;
        setSubmitting(true);
        try {
            const res = await fetch(`${getApiBaseUrl()}/site-content/contact`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: textValue(values, "name"),
                    email: textValue(values, "email"),
                    phone: textValue(values, "phone") || undefined,
                    subject: subject || undefined,
                    message: textValue(values, "message"),
                    answers: serializeAnswers(def, values, consent),
                    captchaToken,
                }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) {
                throw new Error(json?.error || "Something went wrong. Please try again.");
            }
            setSubmitted(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
        } finally {
            setSubmitting(false);
            captchaRef.current?.reset();
            setCaptchaToken(null);
        }
    }

    return (
        <SectionFrame
            id="form"
            index="01"
            label={cfg.eyebrow}
            title={cfg.title}
            intro={cfg.intro}
            aside={
                <dl className="space-y-5 border-t border-slate-300 pt-5 text-sm">
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Campus address</dt>
                        <dd className="mt-1 text-slate-700">{cfg.address}</dd>
                    </div>
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Direct line</dt>
                        <dd className="mt-1 font-bold text-[#11224E]">{cfg.directLine}</dd>
                    </div>
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Visiting hours</dt>
                        <dd className="mt-1 text-slate-700">{cfg.visitingHours}</dd>
                    </div>
                    {(emergency ?? []).map((e) => (
                        <div key={e.label}>
                            <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{e.label}</dt>
                            <dd className="mt-1">
                                <a href={e.href} className="font-bold text-[#11224E] hover:text-[#F87B1B] transition-colors">
                                    {e.value}
                                </a>
                            </dd>
                        </div>
                    ))}
                </dl>
            }
        >
            <div className="rounded-lg border border-slate-300 bg-white p-6 md:p-8">
                {submitted ? (
                    <Alert status="success">
                        <AlertIndicator />
                        <AlertContent>
                            <AlertTitle>{cfg.successTitle}</AlertTitle>
                            <AlertDescription>
                                {cfg.successMessage}
                            </AlertDescription>
                        </AlertContent>
                    </Alert>
                ) : (
                    <form className="space-y-4" onSubmit={handleSubmit}>
                        {error && (
                            <Alert status="error">
                                <AlertIndicator />
                                <AlertContent>
                                    <AlertDescription>{error}</AlertDescription>
                                </AlertContent>
                            </Alert>
                        )}
                        <DynamicFields
                            def={def}
                            values={values}
                            onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
                            consent={consent}
                            onConsentChange={setConsent}
                        />

                        <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />

                        <Button type="submit" size="lg" icon={<Send1 />} className="w-full" disabled={submitting}>
                            {submitting ? "Submitting..." : cfg.submitLabel}
                        </Button>
                    </form>
                )}
            </div>
        </SectionFrame>
    );
}
