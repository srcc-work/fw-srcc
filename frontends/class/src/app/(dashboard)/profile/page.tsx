"use client";
import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
    User2 as IconUser,
    Shield1Check as IconShield,
    Bell1 as IconBell,
    FileText as IconReceipt2,
    Camera1 as IconCamera,
    Copy1 as IconCopy,
    Check as IconCheck,
    Gear1 as IconSettings,
} from "@tailgrids/icons";
import { motion } from "motion/react";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { useNotifications } from "@/lib/toast";
import { shortId } from "@/lib/shortId";
import { mutate } from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { PageTransition } from "@/modules/student/components";
import { apiFetch, supabase } from "@/lib/portal";

import { PageShell } from "@/components/PageShell";
import { PaymentHistorySection } from "./PaymentHistorySection";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));

function CopyButton({ value, size = 16 }: { value: string; size?: number }) {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };
    return (
        <Tooltip label={copied ? "Copied" : "Copy"}>
            <button
                type="button"
                onClick={copy}
                className="inline-flex items-center justify-center rounded-full p-2 hover:opacity-85 text-white"
                style={{ backgroundColor: copied ? "#059669" : "#64748B" }}
            >
                {copied ? <IconCheck size={size} /> : <IconCopy size={size} />}
            </button>
        </Tooltip>
    );
}

function CopyableUid({ value, label }: { value: string; label: string }) {
    return (
        <div className="flex items-center gap-2 w-full">
            <span className="flex-1 h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 text-sm flex items-center font-mono truncate">
                {label}
            </span>
            <CopyButton value={value} />
        </div>
    );
}

function ShortIdPill({ userId }: { userId?: string }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="text-xs font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-full px-2.5 py-1">
                Short ID: {shortId(userId)}
            </span>
            <CopyButton value={shortId(userId) || ""} size={14} />
        </div>
    );
}

export default function SettingsView() {
    const notifications = useNotifications();
    const { user, session } = useStudent();
    const searchParams = useSearchParams();
    const avatarInputRef = useRef<HTMLInputElement | null>(null);
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("profile");
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [form, setForm] = useState({
        fullName: user?.user_metadata?.full_name || "",
        phone: "",
        location: "",
        preferredLanguage: "",
    });

    useEffect(() => {
        const tab = searchParams.get("tab");
        if (tab && ["profile", "payments", "security", "notifications"].includes(tab)) {
            setActiveTab(tab);
        }
    }, [searchParams]);

    useEffect(() => {
        if (!session?.access_token) return;
        apiFetch("/auth/me", session.access_token)
            .then((res) => {
                if (res.profile) {
                    setForm((f) => ({
                        ...f,
                        fullName: res.user?.fullName || f.fullName,
                        phone: res.profile.phone || "",
                        location: res.profile.location || "",
                        preferredLanguage: res.profile.preferredLanguage || "",
                    }));
                }
                setAvatarUrl(res.user?.avatarUrl || null);
            })
            .catch(() => {});
    }, [session?.access_token]);

    const handleAvatarChange = async (file: File) => {
        if (!session?.access_token) return;
        setAvatarUploading(true);
        try {
            const { signedUrl, publicUrl } = await apiFetch("/auth/profile/avatar-upload-url", session.access_token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            const uploadRes = await fetch(signedUrl, {
                method: "PUT",
                headers: { "Content-Type": file.type || "application/octet-stream" },
                body: file,
            });
            if (!uploadRes.ok) throw new Error(`Upload failed (${uploadRes.status})`);
            const res = await apiFetch("/auth/profile/avatar", session.access_token, {
                method: "POST",
                body: JSON.stringify({ avatarUrl: publicUrl }),
            });
            setAvatarUrl(res.avatarUrl);
            mutate(["/auth/me", session.access_token]);
            notifications.show({ title: "Saved", message: "Profile photo updated.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message || "Failed to upload photo.", color: "red" });
        } finally {
            setAvatarUploading(false);
        }
    };

    const handleSave = async () => {
        if (!session?.access_token) return;
        if (form.phone.trim() && !isValidIndianPhone(form.phone)) {
            notifications.show({
                title: "Invalid phone number",
                message: "Enter a valid 10-digit mobile number (e.g. 98765 43210).",
                color: "red",
            });
            return;
        }
        setLoading(true);
        try {
            await apiFetch("/auth/update-profile", session.access_token, {
                method: "POST",
                body: JSON.stringify({ ...form, role: "STUDENT" }),
            });
            await supabase.refreshSession();
            mutate(["/auth/me", session.access_token]);
            notifications.show({ title: "Saved", message: "Profile updated.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(false);
        }
    };

    // Notification deep-links still use ?tab=<section>; sections are stacked on
    // one page now, so the param scrolls to the section instead of swapping panes.
    useEffect(() => {
        if (activeTab === "profile") return;
        document.getElementById(`settings-${activeTab}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [activeTab]);

    return (
        <PageTransition>
            <PageShell>
                <div className="mx-auto w-full max-w-5xl p-6 pb-16">
                    <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleAvatarChange(file);
                            e.target.value = "";
                        }}
                    />

                    <header className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-center">
                        <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            aria-label="Change profile photo"
                            className="relative shrink-0 self-start"
                        >
                            {avatarUrl ? (
                                <img src={avatarUrl} alt={form.fullName || "Profile photo"} className="h-16 w-16 rounded-full object-cover" />
                            ) : (
                                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#11224E] text-xl font-bold text-white">
                                    {(form.fullName || "S")[0]}
                                </span>
                            )}
                            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500">
                                {avatarUploading ? (
                                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-[#11224E]" />
                                ) : (
                                    <IconCamera size={12} />
                                )}
                            </span>
                        </button>
                        <div className="min-w-0 flex-1">
                            <h1 className="text-xl font-bold text-[#11224E] dark:text-white truncate">{form.fullName || "Your profile"}</h1>
                            <p className="text-sm text-slate-500 truncate">{user?.email}</p>
                        </div>
                        <ShortIdPill userId={user?.id} />
                    </header>

                    <SettingsSection id="profile" title="Personal details" description="Shown to your teachers and classmates.">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Full name">
                                <input className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:border-[#11224E] focus:ring-2 focus:ring-[#11224E]/15 text-sm outline-none transition-colors" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                            </Field>
                            <Field label="Email">
                                <input className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:border-[#11224E] focus:ring-2 focus:ring-[#11224E]/15 text-sm outline-none transition-colors bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed" value={user?.email || ""} disabled />
                            </Field>
                            <Field label="Phone">
                                <input className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:border-[#11224E] focus:ring-2 focus:ring-[#11224E]/15 text-sm outline-none transition-colors" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 XXXXX XXXXX" />
                            </Field>
                            <Field label="Location">
                                <input className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:border-[#11224E] focus:ring-2 focus:ring-[#11224E]/15 text-sm outline-none transition-colors" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="City, Country" />
                            </Field>
                            <div className="sm:col-span-2">
                                <Field label="Full ID">
                                    <CopyableUid label={user?.id || "-"} value={user?.id || ""} />
                                </Field>
                            </div>
                        </div>
                        <div className="mt-5 flex justify-end">
                            <Button onClick={handleSave} loading={loading} className="h-10 px-6">
                                Save changes
                            </Button>
                        </div>
                    </SettingsSection>

                    <SettingsSection id="payments" title="Payment history" description="Every payment recorded against your account.">
                        <PaymentHistorySection token={session?.access_token} />
                    </SettingsSection>

                    <SettingsSection id="security" title="Security" description="Password and sign-in protection.">
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                            <li className="flex items-center justify-between gap-4 px-4 py-3">
                                <div>
                                    <p className="text-sm font-medium text-slate-900 dark:text-white">Two-factor authentication</p>
                                    <p className="text-xs text-slate-500">Add an extra layer of security.</p>
                                </div>
                                <Button variant="outline" size="sm">Enable</Button>
                            </li>
                            <li className="flex items-center justify-between gap-4 px-4 py-3">
                                <div>
                                    <p className="text-sm font-medium text-slate-900 dark:text-white">Password</p>
                                    <p className="text-xs text-slate-500">Update your password.</p>
                                </div>
                                <Button variant="outline" size="sm">Update</Button>
                            </li>
                        </ul>
                    </SettingsSection>

                    <SettingsSection id="notifications" title="Email notifications" description="Choose what lands in your inbox.">
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                            <li>
                                <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                                    <input type="checkbox" className="mt-1" defaultChecked />
                                    <span>
                                        <span className="block text-sm font-medium text-slate-900 dark:text-white">Class reminders</span>
                                        <span className="block text-xs text-slate-500">An email 30 minutes before a class starts.</span>
                                    </span>
                                </label>
                            </li>
                            <li>
                                <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
                                    <input type="checkbox" className="mt-1" defaultChecked />
                                    <span>
                                        <span className="block text-sm font-medium text-slate-900 dark:text-white">Assignment deadlines</span>
                                        <span className="block text-xs text-slate-500">When a new test or assignment is due.</span>
                                    </span>
                                </label>
                            </li>
                        </ul>
                    </SettingsSection>
                </div>
            </PageShell>
        </PageTransition>
    );
}

function SettingsSection({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
    return (
        <section id={`settings-${id}`} className="grid gap-4 border-b border-slate-200 dark:border-slate-800 py-8 md:grid-cols-[14rem_1fr] md:gap-10 scroll-mt-24">
            <div>
                <h2 className="text-sm font-semibold text-[#11224E] dark:text-white">{title}</h2>
                <p className="mt-1 text-xs text-slate-500">{description}</p>
            </div>
            <div className="min-w-0">{children}</div>
        </section>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</span>
            {children}
        </label>
    );
}
