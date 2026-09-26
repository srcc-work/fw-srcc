"use client";

import { useRef, useState } from "react";
import {
    User2,
    Envelope1,
    Send1,
} from "@tailgrids/icons";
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
import { useLandingSection } from "@/hooks/useSiteContent";
import { getApiBaseUrl } from "@/lib/siteContent";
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
    const [submitted, setSubmitted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);
    const emergency = useLandingSection("contact", "emergency-contacts", DEFAULT_EMERGENCY);

    async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        const form = new FormData(e.currentTarget);
        const name = String(form.get("name") ?? "").trim();
        const email = String(form.get("email") ?? "").trim();
        const phone = String(form.get("phone") ?? "").trim();
        const subject = String(form.get("track") ?? "").trim();
        const message = String(form.get("message") ?? "").trim();
        if (!name || !email || !message) {
            setError("Please fill in your name, email, and a message.");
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
                body: JSON.stringify({ name, email, phone: phone || undefined, subject: subject || undefined, message, captchaToken }),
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
            label="Enquiry"
            title="Send an academic enquiry"
            intro="Routed directly to an admissions counsellor - enrollment itself always goes through admin review, this form just starts the conversation."
            aside={
                <dl className="space-y-5 border-t border-slate-300 pt-5 text-sm">
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Campus address</dt>
                        <dd className="mt-1 text-slate-700">University Enclave, North Campus Hub, New Delhi 110007</dd>
                    </div>
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Direct line</dt>
                        <dd className="mt-1 font-bold text-[#11224E]">+91 11 4920 7722</dd>
                    </div>
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Visiting hours</dt>
                        <dd className="mt-1 text-slate-700">Mon-Sat: 8:00 AM - 8:00 PM IST</dd>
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
                            <AlertTitle>Enquiry received</AlertTitle>
                            <AlertDescription>
                                Thanks - we&apos;ve received your enquiry and will reach out within 2 hours.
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Student / parent name *</label>
                                <div className="relative">
                                    <User2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                    <Input required name="name" placeholder="Rohan Sharma" className="pl-10" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Email address *</label>
                                <div className="relative">
                                    <Envelope1 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                    <Input required type="email" name="email" placeholder="rohan@example.com" className="pl-10" />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Mobile / WhatsApp number *</label>
                            <div className="flex">
                                <span className="inline-flex items-center px-3.5 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 text-slate-600 font-medium text-sm">
                                    +91
                                </span>
                                <Input required type="tel" name="phone" placeholder="98765 43210" className="rounded-l-none" />
                            </div>
                            <p className="text-[11px] text-slate-400 mt-1">We&apos;ll send an SMS confirmation right after you submit.</p>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Interested in</label>
                            <Select name="track" aria-label="Interested in" placeholder="Select a batch">
                                <SelectTrigger className="w-full rounded-md px-4 py-3">
                                    <SelectValue />
                                    <SelectIndicator />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem id="achiever-xi">Achiever XI</SelectItem>
                                    <SelectItem id="achiever-xii">Achiever XII</SelectItem>
                                    <SelectItem id="pace-xi">Pace XI</SelectItem>
                                    <SelectItem id="pace-xii">Pace XII</SelectItem>
                                    <SelectItem id="faculty">Faculty & career opportunities</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Anything specific we should know?</label>
                            <textarea
                                name="message"
                                placeholder="Current school board, recent test scores, target batch - anything that helps a counsellor prepare."
                                rows={4}
                                className="w-full rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-[#11224E] placeholder:text-slate-400 focus:outline-none focus:border-[#F87B1B] focus:ring-2 focus:ring-[#F87B1B]/20 resize-none"
                            />
                        </div>

                        <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />

                        <Button type="submit" size="lg" icon={<Send1 />} className="w-full" disabled={submitting}>
                            {submitting ? "Submitting..." : "Submit enquiry"}
                        </Button>
                    </form>
                )}
            </div>
        </SectionFrame>
    );
}
