"use client";
import { useRef, useState } from "react";
import { User2, Envelope1, Phone, ArrowRight } from "@tailgrids/icons";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { CaptchaField, type CaptchaFieldHandle } from "@/components/ui/CaptchaField";
import { getApiBaseUrl } from "@/lib/siteContent";
import type { RegistrationState } from "../types";

export function StepRegister({ onRegistered }: { onRegistered: (r: RegistrationState) => void }) {
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [grade, setGrade] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!fullName.trim() || !email.trim()) {
            setError("Name and email are required.");
            return;
        }
        if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
            setError("Please complete the captcha.");
            return;
        }
        setSubmitting(true);
        try {
            const base = getApiBaseUrl();
            const res = await fetch(`${base}/public/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim() || null, grade: grade || null, captchaToken }),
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
                <h2 className="text-2xl font-extrabold text-[#11224E]">Your details</h2>
                <p className="text-sm text-slate-500 mt-1">Start with the basics - you'll pick a batch in a later step.</p>
            </div>
            <form className="space-y-4" onSubmit={submit}>
                <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Full name *</label>
                    <div className="relative">
                        <User2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Anjali Mehra" className="pl-10" />
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Email address *</label>
                    <div className="relative">
                        <Envelope1 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="anjali@example.com" className="pl-10" />
                    </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Mobile number</label>
                        <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" className="pl-10" />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Grade</label>
                        <div className="flex gap-2">
                            {["XI", "XII"].map((g) => (
                                <button
                                    type="button"
                                    key={g}
                                    onClick={() => setGrade(g)}
                                    className={`flex-1 px-3.5 py-3 rounded-xl text-sm font-semibold border transition-colors ${
                                        grade === g ? "bg-[#11224E] text-white border-[#11224E]" : "bg-white text-slate-600 border-slate-200 hover:border-[#11224E]/40"
                                    }`}
                                >
                                    Class {g}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />

                {error && <p className="text-sm text-rose-600 font-medium">{error}</p>}

                <Button type="submit" size="lg" icon={<ArrowRight />} iconPosition="right" className="w-full" disabled={submitting}>
                    {submitting ? "Registering…" : "Continue"}
                </Button>
            </form>
        </Card>
    );
}
