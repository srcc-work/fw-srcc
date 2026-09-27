"use client";

import { useRef, useState } from "react";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { CaptchaField, type CaptchaFieldHandle } from "@/components/ui/CaptchaField";
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectIndicator,
    SelectContent,
    SelectItem,
} from "@/components/tailgrids/core/select";
import { useLandingConfig, useLandingSection } from "@/hooks/useSiteContent";
import { getApiBaseUrl } from "@/lib/siteContent";
import { DEFAULT_COUNSELLING_FORM } from "@/lib/pageConfig";

interface CounsellingContent {
    eyebrow: string;
    title: string;
    description: string;
    checklist: string[];
}

const DEFAULT_COUNSELLING: CounsellingContent = {
    eyebrow: "Personal academic evaluation",
    title: "Book a diagnostic consultation with a subject chair",
    description:
        "Bring recent test papers and problem notes. A faculty chair runs a free 30-minute diagnostic to identify weak topics before batch allocation.",
    checklist: [
        "Direct diagnosis by a senior subject chair, not a sales representative",
        "Personalised study roadmap aligned to Class 11/12 school boards",
        "Full review of test-taking pace and scoring gaps",
    ],
};

export function TeamCounsellingForm() {
    const content = useLandingSection("team", "counselling", DEFAULT_COUNSELLING);
    const cfg = useLandingConfig("forms", "counselling", DEFAULT_COUNSELLING_FORM);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);
    if (!content) return null;

    // Same public enquiry endpoint as the contact page (lands in admin's
    // Enquiries tab) - this form previously had no submit handler at all.
    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        const form = new FormData(e.currentTarget);
        const name = String(form.get("name") ?? "").trim();
        const email = String(form.get("email") ?? "").trim();
        const phone = String(form.get("phone") ?? "").trim();
        const batchId = String(form.get("targetBatch") ?? "").trim();
        const batch = cfg.batchOptions.find((o) => o.value === batchId)?.label ?? batchId;
        if (!name || !email || !phone) {
            setError("Please fill in your name, email and mobile number.");
            return;
        }
        if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
            setError("Please complete the captcha.");
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch(`${getApiBaseUrl()}/site-content/contact`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    email,
                    phone,
                    subject: `Diagnostic consultation${batch ? ` - ${batch}` : ""}`,
                    message: `Callback request for a diagnostic consultation${batch ? ` (target batch: ${batch})` : ""}.`,
                    captchaToken,
                }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok || !json?.success) throw new Error(json?.error || "Something went wrong. Please try again.");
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
        <SectionFrame id="counselling" index="04" label="Diagnostic" title={content.title} intro={content.description}>
            <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
                <ol className="border-t border-[#11224E] self-start">
                    {content.checklist.map((c, i) => (
                        <li key={c} className="flex items-baseline gap-4 border-b border-slate-300 py-4 text-sm text-slate-700">
                            <span className="text-xs font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                            {c}
                        </li>
                    ))}
                </ol>
                {submitted ? (
                    <div className="self-start rounded-lg border border-emerald-600 bg-white p-6 text-sm text-slate-800">
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-600">{content.eyebrow}</p>
                        <p className="mt-2">{cfg.successMessage}</p>
                    </div>
                ) : (
                    <form className="space-y-3 rounded-lg border border-slate-300 bg-white p-6" onSubmit={handleSubmit}>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F87B1B]">{content.eyebrow}</p>
                        <h3 className="text-base font-black text-[#11224E]">{cfg.formTitle}</h3>
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Student / parent name</label>
                            <Input type="text" name="name" placeholder="e.g. Rajesh Malhotra" required />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Email address</label>
                            <Input type="email" name="email" placeholder="you@example.com" required />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Mobile number</label>
                                <Input type="tel" name="phone" placeholder="+91 98765 43210" required />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">{cfg.batchLabel}</label>
                                <Select name="targetBatch" aria-label={cfg.batchLabel} defaultSelectedKey={cfg.batchOptions[0]?.value}>
                                    <SelectTrigger className="w-full rounded-md px-4 py-3">
                                        <SelectValue />
                                        <SelectIndicator />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {cfg.batchOptions.map((o) => (
                                            <SelectItem key={o.value} id={o.value}>{o.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />
                        {error && <p className="text-sm text-red-600 font-medium">{error}</p>}
                        <Button type="submit" className="w-full mt-1" disabled={submitting}>
                            {submitting ? "Sending..." : cfg.submitLabel}
                        </Button>
                        {cfg.privacyNote && <p className="text-[10px] text-center text-slate-500">{cfg.privacyNote}</p>}
                    </form>
                )}
            </div>
        </SectionFrame>
    );
}
