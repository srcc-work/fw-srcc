"use client";
import { Button, FileButton, Loader, TagsInput, Textarea, NumberInput, Badge, Group, CopyButton, ActionIcon, Tooltip } from "@mantine/core";
import { IconCircleCheck, IconCamera, IconCopy, IconCheck } from "@tabler/icons-react";
import { motion } from "motion/react";
import { shortId } from "@/lib/shortId";

function CopyableUid({ value, label }: { value: string; label: string }) {
    return (
        <div className="flex items-center gap-2 w-full">
            <span className="flex-1 h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-500 text-sm flex items-center font-mono truncate">
                {label}
            </span>
            <CopyButton value={value} timeout={1500}>
                {({ copied, copy }) => (
                    <Tooltip label={copied ? "Copied" : "Copy"}>
                        <ActionIcon
                            variant="light"
                            color={copied ? "teal" : "gray"}
                            size="lg"
                            radius="xl"
                            onClick={copy}
                        >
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
            <span className="text-xs font-mono text-[var(--text-muted)] bg-[var(--surface)] border border-[var(--border)] rounded-full px-2.5 py-1">
                Short ID: {shortId(userId)}
            </span>
            <CopyButton value={shortId(userId) || ""} timeout={1500}>
                {({ copied, copy }) => (
                    <Tooltip label={copied ? "Copied" : "Copy short ID"}>
                        <ActionIcon
                            variant="subtle"
                            color={copied ? "teal" : "gray"}
                            size="sm"
                            radius="xl"
                            onClick={copy}
                        >
                            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
                        </ActionIcon>
                    </Tooltip>
                )}
            </CopyButton>
        </div>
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
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            <div className="bg-[var(--surface-card)] border border-[var(--border)] rounded-xl shadow-sm p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                    <FileButton onChange={(file) => file && onAvatarChange(file)} accept="image/*">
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
                                        {(form.fullName || "T")[0]}
                                    </div>
                                )}
                                <div className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-[var(--surface-card)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]">
                                    {avatarUploading ? <Loader size={12} /> : <IconCamera size={14} />}
                                </div>
                            </div>
                        )}
                    </FileButton>
                    <div className="flex-1 text-center sm:text-left">
                        <Group justify="center" gap={8} wrap="nowrap" style={{ justifyContent: "flex-start" }}>
                            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                                {form.fullName || "Teacher"}
                            </h3>
                            {verified && (
                                <Badge
                                    color="teal"
                                    variant="light"
                                    size="sm"
                                    radius="xl"
                                    leftSection={<IconCircleCheck size={12} />}
                                >
                                    Verified Teacher
                                </Badge>
                            )}
                        </Group>
                        <div className="mt-2 flex justify-center sm:justify-start">
                            <ShortIdPill userId={userId} />
                        </div>
                        <p className="text-[var(--text-muted)] text-sm mt-1">
                            {form.qualification || "Add your qualification to complete your public profile."}
                        </p>
                    </div>
                </div>
            </div>

            <div className="bg-[var(--surface-card)] border border-[var(--border)] rounded-xl shadow-sm p-6 sm:p-8">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-5">
                    Account Details
                </h4>
                <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Full Name
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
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
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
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
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
                            value={form.location}
                            onChange={(e) => setForm({ ...form, location: e.target.value })}
                            placeholder="City, Country"
                        />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Full ID (Flextudy UID)
                        </label>
                        <CopyableUid label={userId || "-"} value={userId || ""} />
                    </div>
                </div>
            </div>

            <div className="bg-[var(--surface-card)] border border-[var(--border)] rounded-xl shadow-sm p-6 sm:p-8">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-5">
                    Academic Profile
                </h4>
                <div className="grid gap-6 md:grid-cols-2">
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            Qualification
                        </label>
                        <input
                            className="w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
                            value={form.qualification}
                            onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                            placeholder="e.g. M.Sc Physics, IIT Delhi"
                        />
                    </div>
                    <NumberInput
                        label="Years of Experience"
                        labelProps={{
                            className: "text-xs font-semibold text-slate-500 uppercase tracking-wider",
                        }}
                        value={form.yearsExperience}
                        onChange={(v) => setForm({ ...form, yearsExperience: v === "" ? "" : Number(v) })}
                        min={0}
                        max={60}
                        radius="md"
                        styles={{ input: { height: 44, minHeight: 44, borderRadius: 12 } }}
                    />
                    <div className="md:col-span-2">
                        <TagsInput
                            label="Subjects Taught"
                            labelProps={{
                                className: "text-xs font-semibold text-slate-500 uppercase tracking-wider",
                            }}
                            placeholder="Type a subject and press Enter"
                            value={form.subjectsTaught}
                            onChange={(v) => setForm({ ...form, subjectsTaught: v })}
                            radius="md"
                            styles={{ input: { minHeight: 44, borderRadius: 12 } }}
                        />
                    </div>
                </div>
            </div>

            <div className="bg-[var(--surface-card)] border border-[var(--border)] rounded-xl shadow-sm p-6 sm:p-8">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-5">
                    Professional Bio
                </h4>
                <Textarea
                    label="About You"
                    labelProps={{
                        className: "text-xs font-semibold text-slate-500 uppercase tracking-wider",
                    }}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.currentTarget.value })}
                    placeholder="Share your teaching experience and specialization..."
                    minRows={3}
                    autosize
                    radius="md"
                />
            </div>

            <div className="flex justify-end gap-3">
                <Button
                    onClick={onSave}
                    disabled={loading}
                    className="h-11 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-medium shadow-sm shadow-sky-500/20 transition-all"
                >
                    {loading ? <Loader size="sm" className="mr-2" /> : "Save Changes"}
                </Button>
            </div>
        </motion.div>
    );
}
