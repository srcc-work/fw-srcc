"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle1, Phone, Envelope1 } from "@tailgrids/icons";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { CaptchaField, type CaptchaFieldHandle } from "@/components/ui/CaptchaField";
import { getApiBaseUrl } from "@/lib/siteContent";
import { useLandingSection } from "@/hooks/useSiteContent";

interface CtaContent {
    title: string;
    subtitle: string;
    ctaLabel: string;
    phone: string;
    email: string;
}

const DEFAULT_CTA: CtaContent = {
    title: "Ready to bring your batches onto one system?",
    subtitle: "Leave your number - admissions will call back to walk you through Achiever & Pace batches, fees and enrollment.",
    ctaLabel: "Request callback",
    phone: "+91 00000 00000",
    email: "hello@srcc.example",
};

export default function CTASection() {
    const content = useLandingSection("home", "cta-banner", DEFAULT_CTA);
    if (!content) return null;
    const { title, subtitle, ctaLabel, phone, email } = content;
    return (
        <section id="contact-us" className="scroll-mt-20 bg-[#F87B1B]">
            <Container className="py-16 md:py-24 grid gap-10 lg:grid-cols-12 lg:items-end lg:gap-16">
                <div className="lg:col-span-7">
                    <h2 className="text-3xl sm:text-4xl md:text-5xl font-black leading-[1.05] tracking-tight text-[#11224E]">{title}</h2>
                    <p className="mt-5 max-w-lg text-base md:text-lg leading-relaxed text-[#11224E]/80">{subtitle}</p>
                    <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-2 text-sm font-bold text-[#11224E]">
                        <li className="inline-flex items-center gap-2"><Phone className="w-4 h-4" /> <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="hover:underline">{phone}</a></li>
                        <li className="inline-flex items-center gap-2"><Envelope1 className="w-4 h-4" /> <a href={`mailto:${email}`} className="hover:underline">{email}</a></li>
                    </ul>
                </div>
                <CallbackForm label={ctaLabel} />
            </Container>
        </section>
    );
}

/** Name and number go to the admin's enquiry list. */
function CallbackForm({ label }: { label: string }) {
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
    const [error, setError] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captcha = useRef<CaptchaFieldHandle>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!name.trim()) return setError("Enter your name.");
        if (!/^(\+?91)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, ""))) return setError("Enter a 10-digit mobile number.");
        if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) return setError("Please complete the captcha.");
        setState("sending");
        try {
            const res = await fetch(`${getApiBaseUrl()}/site-content/callback`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, phone, captchaToken }) });
            const json = await res.json().catch(() => null);
            if (!json?.success) throw new Error(json?.error || "Could not send your request. Please try again.");
            setState("sent");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Could not send your request. Please try again.");
            setState("idle");
            captcha.current?.reset();
            setCaptchaToken(null);
        }
    };

    if (state === "sent") {
        return (
            <div role="status" className="raise flex items-start gap-3 rounded-2xl bg-white p-6 text-[#11224E] lg:col-span-5">
                <CheckCircle1 className="h-6 w-6 shrink-0 text-emerald-600" />
                <p><strong className="block">Request received</strong>Our admissions team will call you on {phone}.</p>
            </div>
        );
    }
    return (
        <form onSubmit={submit} noValidate className="raise flex flex-col gap-4 rounded-2xl bg-white p-6 lg:col-span-5">
            <div>
                <label htmlFor="cta-name" className="mb-1.5 block text-sm font-bold text-[#11224E]">Your name</label>
                <Input id="cta-name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
                <label htmlFor="cta-phone" className="mb-1.5 block text-sm font-bold text-[#11224E]">Mobile number</label>
                <Input id="cta-phone" type="tel" name="phone" autoComplete="tel" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <CaptchaField ref={captcha} onToken={setCaptchaToken} />
            {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
            <Button type="submit" variant="secondary" disabled={state === "sending"} icon={<ArrowRight />} className="w-full">{state === "sending" ? "Sending..." : label}</Button>
        </form>
    );
}
