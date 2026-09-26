"use client";

import { useRef, useState } from "react";
import { User2, Envelope1, Phone, Send1, Paperclip2, CheckCircle1 } from "@tailgrids/icons";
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
import { getApiBaseUrl } from "@/lib/siteContent";

const SUBJECT_OPTIONS = ["Accounts", "Business Studies", "Economics", "Applied Maths"];

export function ApplyForm() {
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [qualification, setQualification] = useState("");
    const [yearsExperience, setYearsExperience] = useState("");
    const [subjects, setSubjects] = useState<string[]>([]);
    const [preferredMode, setPreferredMode] = useState("");
    const [availability, setAvailability] = useState("");
    const [resume, setResume] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const captchaRef = useRef<CaptchaFieldHandle>(null);

    const toggleSubject = (s: string) => {
        setSubjects((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        if (!fullName.trim() || !email.trim() || !qualification.trim()) {
            setErrorMsg("Name, email, and qualification are required.");
            return;
        }
        if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !captchaToken) {
            setErrorMsg("Please complete the captcha.");
            return;
        }
        setSubmitting(true);
        try {
            const base = getApiBaseUrl();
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
            const res = await fetch(`${base}/public/teacher-applications`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    fullName: fullName.trim(),
                    email: email.trim(),
                    phone: phone.trim() || null,
                    qualification: qualification.trim(),
                    yearsExperience: yearsExperience ? Number(yearsExperience) : null,
                    subjects,
                    preferredMode: preferredMode || null,
                    availability: availability.trim() || null,
                    resumePath,
                    captchaToken,
                }),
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
            label="Application"
            title="Faculty application"
            intro="Shortlisted candidates get an invite link to set up their own teacher portal account."
            aside={
                <ol className="border-t border-slate-300 text-sm">
                    {["Submit the form and resume", "Academic council reviews", "Shortlisted: invite link by email", "Set your password, start teaching"].map((t, i) => (
                        <li key={t} className="flex items-baseline gap-4 border-b border-slate-300 py-3 text-slate-700">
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
                            <span>Thanks - your application has been received. Our academic council will reach out if shortlisted.</span>
                        </div>
                    ) : (
                        <form className="space-y-4" onSubmit={submit}>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Mobile number</label>
                                <div className="relative">
                                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                    <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" className="pl-10" />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Highest qualification *</label>
                                    <Input required value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="M.Com, B.Ed" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Years of teaching experience</label>
                                    <Input type="number" min={0} value={yearsExperience} onChange={(e) => setYearsExperience(e.target.value)} placeholder="5" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Subjects you can teach</label>
                                <div className="flex flex-wrap gap-2">
                                    {SUBJECT_OPTIONS.map((s) => {
                                        const active = subjects.includes(s);
                                        return (
                                            <button
                                                type="button"
                                                key={s}
                                                onClick={() => toggleSubject(s)}
                                                className={`px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors ${
                                                    active ? "bg-[#11224E] text-white border-[#11224E]" : "bg-white text-slate-600 border-slate-200 hover:border-[#11224E]/40"
                                                }`}
                                            >
                                                {s}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Preferred mode</label>
                                <Select
                                    value={preferredMode || undefined}
                                    onChange={(v: any) => setPreferredMode(v ? String(v) : "")}
                                    aria-label="Preferred mode"
                                    placeholder="Select a mode"
                                >
                                    <SelectTrigger className="w-full rounded-md px-4 py-3">
                                        <SelectValue />
                                        <SelectIndicator />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem id="ONLINE">Online</SelectItem>
                                        <SelectItem id="OFFLINE">In-person (Delhi campus)</SelectItem>
                                        <SelectItem id="HYBRID">Hybrid</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Availability</label>
                                <Input value={availability} onChange={(e) => setAvailability(e.target.value)} placeholder="Weekday evenings, weekends" />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Resume (PDF/DOC)</label>
                                <label className="flex items-center gap-2.5 rounded-md border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-500 cursor-pointer hover:border-[#F87B1B]">
                                    <Paperclip2 className="w-4 h-4 shrink-0" />
                                    {resume ? resume.name : "Choose a file"}
                                    <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => setResume(e.target.files?.[0] || null)} />
                                </label>
                            </div>

                            <CaptchaField ref={captchaRef} onToken={setCaptchaToken} />

                            {errorMsg && <p className="text-sm text-red-600 font-medium">{errorMsg}</p>}

                            <Button type="submit" size="lg" icon={<Send1 />} className="w-full" disabled={submitting}>
                                {submitting ? "Submitting…" : "Submit application"}
                            </Button>
                        </form>
                    )}
            </div>
        </SectionFrame>
    );
}
