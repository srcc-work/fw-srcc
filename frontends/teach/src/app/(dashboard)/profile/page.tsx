"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { User2, Bell1 } from "@tailgrids/icons";
import { Shield1Check, Gear1 } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { mutate } from "swr";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { apiFetch, supabase } from "@/lib/portal";

import { PageShell } from "@/components/PageShell";
import { ProfileTab, ProfileFormValues } from "./components/ProfileTab";
import { SecurityTab } from "./components/SecurityTab";
import { PreferencesTab } from "./components/PreferencesTab";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));

export default function SettingsView() {
    const notifications = useNotifications();
    const { user, session } = useTeacher();
    const searchParams = useSearchParams();
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState("profile");
    const [verified, setVerified] = useState(false);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [form, setForm] = useState<ProfileFormValues>({
        fullName: user?.user_metadata?.full_name || "",
        phone: "",
        location: "",
        bio: "",
        qualification: "",
        yearsExperience: "",
        subjectsTaught: [],
    });

    useEffect(() => {
        const tab = searchParams.get("tab");
        if (
            tab &&
            ["profile", "security", "preferences"].includes(tab)
        ) {
            setActiveTab(tab);
        }
    }, [searchParams]);

    useEffect(() => {
        if (!session?.access_token) return;
        apiFetch("/auth/me", session.access_token)
            .then((res) => {
                if (res.profile) {
                    let subjectsTaught: string[] = [];
                    try {
                        subjectsTaught = res.profile.subjectsTaught
                            ? JSON.parse(res.profile.subjectsTaught)
                            : [];
                    } catch {
                        subjectsTaught = [];
                    }
                    setForm((f) => ({
                        ...f,
                        fullName: res.user?.fullName || f.fullName,
                        phone: res.profile.phone || "",
                        location: res.profile.location || "",
                        bio: res.profile.bio || "",
                        qualification: res.profile.qualification || "",
                        yearsExperience:
                            res.profile.yearsExperience === null ||
                            res.profile.yearsExperience === undefined
                                ? ""
                                : res.profile.yearsExperience,
                        subjectsTaught,
                    }));
                    setVerified(!!res.profile.verified);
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
            // Invalidate the shared /auth/me SWR cache TeacherContext reads
            // from - without this, GlobalNavbar (and everywhere else fed by
            // the context) kept showing the stale pre-upload avatar until an
            // unrelated future revalidation, even though this page's own
            // local state already had the new one.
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
                body: JSON.stringify({
                    fullName: form.fullName,
                    phone: form.phone,
                    location: form.location,
                    role: "TEACHER",
                    qualification: form.qualification,
                    yearsExperience: form.yearsExperience === "" ? null : form.yearsExperience,
                    subjectsTaught: form.subjectsTaught,
                    bio: form.bio,
                }),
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
        { id: "profile", icon: User2, label: "Profile" },
        { id: "security", icon: Shield1Check, label: "Security" },
        { id: "preferences", icon: Bell1, label: "Preferences" },
    ];

    return (
        <PageTransition>
            <PageShell title="Settings" icon={<Gear1 size={20} />}>
                <div className="w-full p-4 sm:p-6">
                    <div className="max-w-[1100px] mx-auto w-full pb-10 grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)] items-start">
                        <nav aria-label="Settings sections" className="flex lg:flex-col gap-1 overflow-x-auto lg:sticky lg:top-4">
                            {tabs.map((t) => {
                                const on = activeTab === t.id;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setActiveTab(t.id)}
                                        aria-current={on ? "page" : undefined}
                                        className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                                            on ? "bg-[#11224E] text-white" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                        }`}
                                    >
                                        <t.icon size={16} />
                                        {t.label}
                                    </button>
                                );
                            })}
                        </nav>

                        <div className="min-w-0 space-y-6">
                            {activeTab === "profile" && (
                                <ProfileTab
                                    form={form}
                                    setForm={setForm}
                                    email={user?.email}
                                    userId={user?.id}
                                    verified={verified}
                                    loading={loading}
                                    onSave={handleSave}
                                    avatarUrl={avatarUrl}
                                    avatarUploading={avatarUploading}
                                    onAvatarChange={handleAvatarChange}
                                />
                            )}
                            {activeTab === "security" && <SecurityTab />}
                            {activeTab === "preferences" && <PreferencesTab />}
                        </div>
                    </div>
                </div>
            </PageShell>
        </PageTransition>
    );
}
