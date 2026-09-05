"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import {
    IconUser,
    IconShield,
    IconBell,
    IconCalendarCheck,
    IconBook2,
    IconReceipt2,
    IconCamera,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { Button, FileButton, Loader, CopyButton, ActionIcon, Tooltip } from "@mantine/core";
import { IconCopy, IconCheck } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { shortId } from "@/lib/shortId";
import { mutate } from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { PageTransition } from "@/modules/student/components";
import { apiFetch, supabase } from "@/lib/portal";
import dynamic from "next/dynamic";

import { PageShell } from "@/components/PageShell";
import { IconSettings } from "@tabler/icons-react";
import { LearningPreferencesSection } from "./LearningPreferencesSection";
import { PaymentHistorySection } from "./PaymentHistorySection";
import { ParentalControlSection } from "./ParentalControlSection";
import { IconUsers } from "@tabler/icons-react";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));

function CopyableUid({ value, label }: { value: string; label: string }) {
    return (
        <div className="flex items-center gap-2 w-full">
            <span className="flex-1 h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 text-sm flex items-center font-mono truncate">
                {label}
            </span>
            <CopyButton value={value} timeout={1500}>
                {({ copied, copy }) => (
                    <Tooltip label={copied ? "Copied" : "Copy"}>
                        <ActionIcon variant="light" color={copied ? "teal" : "gray"} size="lg" radius="xl" onClick={copy}>
                            {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                        </ActionIcon>
                    </Tooltip>
                )}
            </CopyButton>
        </div>
    );
}

function ShortIdPill({ userId }: { userId?: string }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="text-xs font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-full px-2.5 py-1">
                Short ID: {shortId(userId)}
            </span>
            <CopyButton value={shortId(userId) || ""} timeout={1500}>
                {({ copied, copy }) => (
                    <Tooltip label={copied ? "Copied" : "Copy short ID"}>
                        <ActionIcon variant="subtle" color={copied ? "teal" : "gray"} size="sm" radius="xl" onClick={copy}>
                            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                        </ActionIcon>
                    </Tooltip>
                )}
            </CopyButton>
        </div>
    );
}

export default function SettingsView() {
    const { user, session } = useStudent();
    const searchParams = useSearchParams();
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
        if (tab && ["profile", "preferences", "payments", "security", "notifications", "parental-control"].includes(tab)) {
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
        { id: "preferences", icon: IconBook2, label: "Learning Preferences" },
        { id: "payments", icon: IconReceipt2, label: "Payment History" },
        { id: "parental-control", icon: IconUsers, label: "Parental Control" },
        { id: "security", icon: IconShield, label: "Account Security" },
        { id: "notifications", icon: IconBell, label: "Notifications" },
    ];

    return (
        <PageTransition>
            <PageShell title="Settings" icon={<IconSettings size={20} />}>
                <div className="w-full p-6">
                    <div className="flex flex-col md:flex-row gap-8 max-w-6xl mx-auto w-full pb-10">
                        <div className="w-full md:w-64 shrink-0 flex md:flex-col gap-2 md:gap-1 overflow-x-auto no-scrollbar pb-2 md:pb-0">
                            {tabs.map((t) => (
                                <button
                                    key={t.id}
                                    onClick={() => setActiveTab(t.id)}
                                    className={`flex-shrink-0 md:w-full flex items-center justify-center md:justify-start md:gap-3 px-4 py-3 md:py-2.5 rounded-lg text-sm font-medium transition-colors ${activeTab === t.id ? "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400" : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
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
                                            <FileButton onChange={(file) => file && handleAvatarChange(file)} accept="image/*">
                                                {(props) => (
                                                    <div className="relative shrink-0 cursor-pointer" {...props}>
                                                        {avatarUrl ? (
                                                            <img
                                                                src={avatarUrl}
                                                                alt={form.fullName || "Profile photo"}
                                                                className="h-20 w-20 rounded-full object-cover border border-sky-200 dark:border-sky-800/50"
                                                            />
                                                        ) : (
                                                            <div className="flex items-center justify-center rounded-full bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 text-2xl h-20 w-20 border border-sky-200 dark:border-sky-800/50 font-bold">
                                                                {(form.fullName || "S")[0]}
                                                            </div>
                                                        )}
                                                        <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500">
                                                            {avatarUploading ? <Loader size={12} /> : <IconCamera size={14} />}
                                                        </div>
                                                    </div>
                                                )}
                                            </FileButton>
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
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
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
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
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
                                                    className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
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
                                                    Full ID (Flextudy UID)
                                                </label>
                                                <CopyableUid label={user?.id || "-"} value={user?.id || ""} />
                                            </div>
                                        </div>
                                        <div className="mt-8 flex justify-end pt-6 border-t border-slate-100 dark:border-slate-800">
                                            <Button
                                                onClick={handleSave}
                                                disabled={loading}
                                                className="w-full sm:w-auto h-11 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-medium shadow-sm shadow-sky-500/20 transition-all"
                                            >
                                                {loading ? (
                                                    <Loader
                                                        size="sm"
                                                        className="mr-2"
                                                    />
                                                ) : (
                                                    "Save Profile Changes"
                                                )}
                                            </Button>
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            {activeTab === "preferences" && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="space-y-6"
                                >
                                    <LearningPreferencesSection token={session?.access_token} />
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

                            {activeTab === "parental-control" && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="space-y-6"
                                >
                                    <ParentalControlSection token={session?.access_token} />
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
