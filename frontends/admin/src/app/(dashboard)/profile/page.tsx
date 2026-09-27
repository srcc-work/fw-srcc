"use client";
import { useEffect, useRef, useState } from "react";
import { User2, Camera1, Locked3 } from "@tailgrids/icons";
import { mutate } from "swr";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/FormFields";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch, supabase, rewriteAssetUrl } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import Image from "next/image";

export default function AdminProfilePage() {
    const { session, user, fullName: liveFullName } = useAdmin();
    const notifications = useNotifications();
    const { colorScheme } = useColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [fullName, setFullName] = useState("");
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);

    useEffect(() => {
        setFullName(liveFullName || user?.user_metadata?.full_name || "");
        setAvatarUrl(user?.user_metadata?.avatar_url || null);
    }, [user, liveFullName]);

    const handleAvatarPick = async (file: File) => {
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
        if (fullName.trim().length < 2) {
            notifications.show({ title: "Invalid name", message: "Full name must be at least 2 characters.", color: "gray" });
            return;
        }
        setSaving(true);
        try {
            await apiFetch("/auth/update-profile", session.access_token, {
                method: "POST",
                body: JSON.stringify({ fullName: fullName.trim(), role: "ADMIN" }),
            });
            await supabase.refreshSession();
            mutate(["/auth/me", session.access_token]);
            notifications.show({ title: "Saved", message: "Profile updated.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    const handleSendPasswordReset = async () => {
        if (!user?.email || !session?.access_token) return;
        setSendingReset(true);
        try {
            await apiFetch("/auth/forgot-password", session.access_token, {
                method: "POST",
                body: JSON.stringify({ email: user.email }),
            });
            notifications.show({ title: "Sent", message: "Password reset link sent to your email.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message || "Failed to send reset link.", color: "red" });
        } finally {
            setSendingReset(false);
        }
    };

    return (
        <div className="w-full">
            <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8 pb-8 border-b" style={{ borderColor: c.border }}>
                    <div className="relative shrink-0">
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleAvatarPick(file);
                            }}
                        />
                        {avatarUrl ? (
                            <Image
                                src={rewriteAssetUrl(avatarUrl)}
                                alt={fullName || "Admin"}
                                width={96}
                                height={96}
                                className="rounded-2xl object-cover"
                                style={{ width: 96, height: 96 }}
                            />
                        ) : (
                            <div
                                className="flex h-24 w-24 items-center justify-center rounded-2xl text-3xl font-bold text-white"
                                style={{ backgroundColor: colors.secondary }}
                            >
                                {(fullName || user?.email || "A").charAt(0).toUpperCase()}
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={avatarUploading}
                            className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full text-white disabled:opacity-60"
                            style={{ backgroundColor: colors.primary }}
                            aria-label="Change photo"
                        >
                            <Camera1 size={14} />
                        </button>
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: c.textMuted }}>Administrator</p>
                        <h1 className="truncate text-2xl font-bold" style={{ color: c.textPrimary }}>{fullName || "Admin"}</h1>
                        <p className="truncate text-sm" style={{ color: c.textMuted }}>{user?.email}</p>
                    </div>
                </div>

                <section className="grid gap-x-10 gap-y-4 py-8 border-b md:grid-cols-[12rem_1fr]" style={{ borderColor: c.border }}>
                    <div>
                        <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>Account details</p>
                        <p className="mt-1 text-xs" style={{ color: c.textMuted }}>Name shown across the admin console.</p>
                    </div>
                    <div className="space-y-4">
                        <TextInput label="Full name" value={fullName} onChange={setFullName} />
                        <TextInput label="Email" value={user?.email || ""} onChange={() => {}} disabled />
                        <div className="flex justify-end">
                            <Button onClick={handleSave} loading={saving}>Save changes</Button>
                        </div>
                    </div>
                </section>

                <section className="grid gap-x-10 gap-y-4 py-8 md:grid-cols-[12rem_1fr]">
                    <div>
                        <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: c.textPrimary }}>
                            <Locked3 size={15} /> Password
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <p className="text-sm" style={{ color: c.textMuted }}>
                            Send a password reset link to {user?.email || "your email"}.
                        </p>
                        <Button variant="outline" onClick={handleSendPasswordReset} loading={sendingReset}>
                            Send reset link
                        </Button>
                    </div>
                </section>
            </div>
        </div>
    );
}