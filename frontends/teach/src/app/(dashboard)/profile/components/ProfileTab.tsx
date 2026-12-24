"use client";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { TagsInput, Textarea } from "@/components/ui/FormFields";
import { Tooltip } from "@/components/ui/Tooltip";
import { CheckCircle1, Camera1, Copy1, Check } from "@tailgrids/icons";
import { motion } from "motion/react";
import { shortId } from "@/lib/shortId";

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
                className="inline-flex items-center justify-center rounded-full p-2 hover:opacity-75 text-white"
                style={{ backgroundColor: copied ? "#059669" : "#64748B" }}
            >
                {copied ? <Check size={size} /> : <Copy1 size={size} />}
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
            <span className="text-xs font-mono text-[var(--text-muted)] bg-[var(--surface)] border border-[var(--border)] rounded-full px-2.5 py-1">
                Short ID: {shortId(userId)}
            </span>
            <CopyButton value={shortId(userId) || ""} size={14} />
        </div>
    );
}

function Badge({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
    return (
        <span
            className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2.5 py-0.5"
            style={{ backgroundColor: "#059669", color: "#FFFFFF" }}
        >
            {icon}
            {children}
        </span>
    );
}

export interface ProfileFormValues {
    fullName: string;
    phone: string;
    location: string;
    bio: string;
    qualification: string;
    yearsExperience: number | "";
    subjectsTaught: string[];
}

export function ProfileTab({
    form,
    setForm,
    email,
    userId,
    verified,
    loading,
    onSave,
    avatarUrl,
    avatarUploading,
    onAvatarChange,
}: {
    form: ProfileFormValues;
    setForm: (form: ProfileFormValues) => void;
    email?: string;
    userId?: string;
    verified?: boolean;
    loading: boolean;
    onSave: () => void;
    avatarUrl?: string | null;
    avatarUploading?: boolean;
    onAvatarChange: (file: File) => void;
}) {
    const avatarInputRef = useRef<HTMLInputElement | null>(null);

    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-0"
        >
            <div className="border-b border-[var(--border)] pb-8">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                    <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) onAvatarChange(file);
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
                                className="h-20 w-20 rounded-full object-cover border border-slate-200 dark:border-slate-700/50"
                            />
                        ) : (
                            <Avatar name={form.fullName || "T"} size={80} className="text-2xl font-bold" />
                        )}
                        <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[var(--surface-card)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]">
                            {avatarUploading ? (
                                <span className="w-3 h-3 rounded-full border-2 border-slate-300 border-t-[#11224E] animate-spin" />
                            ) : (
                                <Camera1 size={14} />
                            )}
                        </div>
                    </div>
                    <div className="flex-1 text-center sm:text-left">
                        <div className="flex items-center gap-2 flex-nowrap justify-center sm:justify-start">
                            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                                {form.fullName || "Teacher"}
                            </h3>
                            {verified && (
                                <Badge icon={<CheckCircle1 size={12} />}>Verified Teacher</Badge>
                            )}
                        </div>
                        <div className="mt-2 flex justify-center sm:justify-start">
                            <ShortIdPill userId={userId} />
                        </div>
                        <p className="text-[var(--text-muted)] text-sm mt-1">
                            {form.qualification || "Add your qualification to complete your public profile."}
                        </p>
                    </div>
                </div>
            </div>

            <section className="grid grid-cols-1 gap-x-10 gap-y-4 border-b border-[var(--border)] py-8 md:grid-cols-[12rem_1fr]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Account Details
                </h4>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Full Name
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#F87B1B] focus:ring-4 focus:ring-[#F87B1B]/10 transition-all text-sm outline-none"
                            value={form.fullName}
                            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Email Address
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-not-allowed text-sm"
                            value={email || ""}
                            disabled
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Phone Number
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#F87B1B] focus:ring-4 focus:ring-[#F87B1B]/10 transition-all text-sm outline-none"
                            value={form.phone}
                            onChange={(e) => setForm({ ...form, phone: e.target.value })}
                            placeholder="+91 XXXXX XXXXX"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Location
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#F87B1B] focus:ring-4 focus:ring-[#F87B1B]/10 transition-all text-sm outline-none"
                            value={form.location}
                            onChange={(e) => setForm({ ...form, location: e.target.value })}
                            placeholder="City, Country"
                        />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Full ID (SRCC UID)
                        </label>
                        <CopyableUid label={userId || "-"} value={userId || ""} />
                    </div>
                </div>
            </section>

            <section className="grid grid-cols-1 gap-x-10 gap-y-4 border-b border-[var(--border)] py-8 md:grid-cols-[12rem_1fr]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Academic Profile
                </h4>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Qualification
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#F87B1B] focus:ring-4 focus:ring-[#F87B1B]/10 transition-all text-sm outline-none"
                            value={form.qualification}
                            onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                            placeholder="e.g. M.Sc Physics, IIT Delhi"
                        />
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Years of Experience
                        </label>
                        <input
                            type="number"
                            min={0}
                            max={60}
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-[#F87B1B] focus:ring-4 focus:ring-[#F87B1B]/10 transition-all text-sm outline-none"
                            value={form.yearsExperience}
                            onChange={(e) => setForm({ ...form, yearsExperience: e.target.value === "" ? "" : Number(e.target.value) })}
                        />
                    </div>
                    <div className="md:col-span-2 [&_label]:mb-2 [&_label]:text-xs [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-slate-500">
                        <TagsInput
                            label="Subjects Taught"
                            placeholder="Type a subject and press Enter"
                            value={form.subjectsTaught}
                            onChange={(v) => setForm({ ...form, subjectsTaught: v })}
                        />
                    </div>
                </div>
            </section>

            <section className="grid grid-cols-1 gap-x-10 gap-y-4 border-b border-[var(--border)] py-8 md:grid-cols-[12rem_1fr]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Professional Bio
                </h4>
                <div className="[&_label]:mb-2 [&_label]:text-xs [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-slate-500">
                <Textarea
                    label="About You"
                    value={form.bio}
                    onChange={(v) => setForm({ ...form, bio: v })}
                    placeholder="Share your teaching experience and specialization..."
                    minRows={3}
                />
                </div>
            </section>

            <div className="flex justify-end gap-3 pt-6">
                <Button onClick={onSave} loading={loading} className="h-11 px-6 rounded-xl">
                    Save Changes
                </Button>
            </div>
        </motion.div>
    );
}
