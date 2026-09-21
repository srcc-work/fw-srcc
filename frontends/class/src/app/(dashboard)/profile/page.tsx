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
                style={{ backgroundColor: copied ? "#0CA678" : "#64748B" }}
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

    const tabs = [
        { id: "profile", icon: IconUser, label: "Public Profile" },
        { id: "payments", icon: IconReceipt2, label: "Payment History" },
        { id: "security", icon: IconShield, label: "Account Security" },
        { id: "notifications", icon: IconBell, label: "Notifications" },
    ];

    return (
        <PageTransition>
            <PageShell>
                <div className="w-full p-6">
                    <div className="flex flex-col md:flex-row gap-8 w-full pb-10">
                        <div className="w-full md:w-64 shrink-0 flex md:flex-col gap-2 md:gap-1 overflow-x-auto no-scrollbar pb-2 md:pb-0">
                            {tabs.map((t) => (
                                <button
                                    key={t.id}
                                    onClick={() => setActiveTab(t.id)}
                                    className={`flex-shrink-0 md:w-full flex items-center justify-center md:justify-start md:gap-3 px-4 py-3 md:py-2.5 rounded-lg text-sm font-medium transition-colors ${activeTab === t.id ? "bg-[#11224E] text-white" : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
                                >
                                    <t.icon size={20} className="shrink-0 md:w-[18px] md:h-[18px]" />
                                    <span className="hidden md:inline">{t.label}</span>
                                </button>
                            ))}
                        </div>

                        <div className="flex-1 space-y-6">
                            {activeTab === "profile" && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="space-y-6"
                                >
                                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                                        <div className="flex flex-col sm:flex-row items-center gap-6 border-b border-slate-100 dark:border-slate-800 pb-6 mb-6">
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
                                            <div
                                                className="relative shrink-0 cursor-pointer"
                                                onClick={() => avatarInputRef.current?.click()}
                                            >
                                                {avatarUrl ? (
                                                    <img
                                                        src={avatarUrl}
                                                        alt={form.fullName || "Profile photo"}
                                                        className="h-20 w-20 rounded-full object-cover border border-[#11224E]/20 dark:border-[#F87B1B]/40"
                                                    />
                                                ) : (
                                                    <div className="flex items-center justify-center rounded-full text-white text-2xl h-20 w-20 font-bold" style={{ backgroundColor: "#11224E" }}>
                                                        {(form.fullName || "S")[0]}
                                                    </div>
                                                )}
                                                <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500">
                                                    {avatarUploading ? (
                                                        <span className="w-3 h-3 rounded-full border-2 border-slate-300 border-t-[#11224E] animate-spin" />
                                                    ) : (
                                                        <IconCamera size={14} />
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex-1 text-center sm:text-left">
                                                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                                                    {form.fullName || "Profile Avatar"}
                                                </h3>
                                                <div className="mt-1.5 flex justify-center sm:justify-start">
                                                    <ShortIdPill userId={user?.id} />
                                                </div>
                                                <p className="text-slate-500 text-sm mt-1.5">
                                                    Click your photo to change it. Displayed to
                                                    your teachers and
                                                    classmates.
                                                </p>
                                            </div>
                                        </div>
                                        <div className="grid gap-6 md:grid-cols-2">
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                                    Full Name
                                                </label>
                                                <input
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#11224E] focus:ring-4 focus:ring-[#11224E]/10 transition-all text-sm outline-none"
                                                    value={form.fullName}
                                                    onChange={(e) =>
                                                        setForm({
                                                            ...form,
                                                            fullName:
                                                                e.target.value,
                                                        })
                                                    }
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                                    Email Address
                                                </label>
                                                <input
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed text-sm"
                                                    value={user?.email || ""}
                                                    disabled
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                                    Phone Number
                                                </label>
                                                <input
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#11224E] focus:ring-4 focus:ring-[#11224E]/10 transition-all text-sm outline-none"
                                                    value={form.phone}
                                                    onChange={(e) =>
                                                        setForm({
                                                            ...form,
                                                            phone: e.target
                                                                .value,
                                                        })
                                                    }
                                                    placeholder="+91 XXXXX XXXXX"
                                                />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                                    Location
                                                </label>
                                                <input
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#11224E] focus:ring-4 focus:ring-[#11224E]/10 transition-all text-sm outline-none"
                                                    value={form.location}
                                                    onChange={(e) =>
                                                        setForm({
                                                            ...form,
                                                            location:
                                                                e.target.value,
                                                        })
                                                    }
                                                    placeholder="City, Country"
                                                />
                                            </div>
                                            <div className="space-y-2 md:col-span-2">
                                                <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                                                    Full ID
                                                </label>
                                                <CopyableUid label={user?.id || "-"} value={user?.id || ""} />
                                            </div>
                                        </div>
                                        <div className="mt-8 flex justify-end pt-6 border-t border-slate-100 dark:border-slate-800">
                                            <Button
                                                onClick={handleSave}
                                                loading={loading}
                                                fullWidth
                                                className="sm:w-auto h-11 px-6 rounded-xl shadow-sm shadow-[#11224E]/20"
                                            >
                                                Save Profile Changes
                                            </Button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            {activeTab === "payments" && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="space-y-6"
                                >
                                    <PaymentHistorySection token={session?.access_token} />
                                </motion.div>
                            )}

                            {activeTab === "security" && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="space-y-6"
                                >
                                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">
                                            Password & Authentication
                                        </h3>
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-lg">
                                                <div>
                                                    <p className="font-medium text-slate-900 dark:text-white text-sm">
                                                        Two-Factor
                                                        Authentication
                                                    </p>
                                                    <p className="text-xs text-slate-500 mt-1">
                                                        Add an extra layer of
                                                        security.
                                                    </p>
                                                </div>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                >
                                                    Enable
                                                </Button>
                                            </div>
                                            <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-800 rounded-lg">
                                                <div>
                                                    <p className="font-medium text-slate-900 dark:text-white text-sm">
                                                        Change Password
                                                    </p>
                                                    <p className="text-xs text-slate-500 mt-1">
                                                        Update your password.
                                                    </p>
                                                </div>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                >
                                                    Update
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            {activeTab === "notifications" && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="space-y-6"
                                >
                                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-6">
                                            Email Notifications
                                        </h3>
                                        <div className="space-y-4">
                                            <label className="flex items-start gap-3 p-4 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                <input
                                                    type="checkbox"
                                                    className="mt-1"
                                                    defaultChecked
                                                />
                                                <div>
                                                    <p className="font-medium text-slate-900 dark:text-white text-sm">
                                                        Class Reminders
                                                    </p>
                                                    <p className="text-xs text-slate-500 mt-0.5">
                                                        Receive emails 30
                                                        minutes before a class
                                                        starts.
                                                    </p>
                                                </div>
                                            </label>
                                            <label className="flex items-start gap-3 p-4 border border-slate-200 dark:border-slate-800 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                                <input
                                                    type="checkbox"
                                                    className="mt-1"
                                                    defaultChecked
                                                />
                                                <div>
                                                    <p className="font-medium text-slate-900 dark:text-white text-sm">
                                                        Assignment Deadlines
                                                    </p>
                                                    <p className="text-xs text-slate-500 mt-0.5">
                                                        Get notified when a new
                                                        test or assignment is
                                                        due.
                                                    </p>
                                                </div>
                                            </label>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </div>
                    </div>
                </div>
            </PageShell>
        </PageTransition>
    );
}
