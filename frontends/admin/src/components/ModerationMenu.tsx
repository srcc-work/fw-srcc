"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import {
    Comment1,
    ClockThree,
    Locked3,
    RefreshCircle1Clockwise,
    Pencil1,
    Trash1,
} from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Textarea, SegmentedControl } from "@/components/ui/FormFields";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useNotifications } from "@/lib/toast";

const SUSPEND_PRESETS = [
    { label: "1 day", value: "1" },
    { label: "3 days", value: "3" },
    { label: "7 days", value: "7" },
    { label: "30 days", value: "30" },
];

// One full-width row in the account-actions drawer: icon, label and a line of
// consequence text, so the effect of an action is readable before it is chosen.
function ActionRow({
    icon,
    label,
    hint,
    onClick,
    danger,
}: {
    icon: React.ReactNode;
    label: string;
    hint: string;
    onClick: () => void;
    danger?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="flex w-full items-start gap-3 border-b border-slate-100 px-1 py-3 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
        >
            <span className={`mt-0.5 shrink-0 ${danger ? "text-red-600" : "text-[#11224E] dark:text-slate-200"}`}>{icon}</span>
            <span className="min-w-0">
                <span className={`block text-sm font-semibold ${danger ? "text-red-600" : "text-slate-900 dark:text-white"}`}>{label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>
            </span>
        </button>
    );
}

function ActionGroup({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="mb-5">
            <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</h3>
            <div className="border-t border-slate-200 dark:border-slate-700">{children}</div>
        </section>
    );
}

/**
 * Row-level moderation actions for the students/teachers management tables -
 * platform-wide account moderation (distinct from Phase 8's course-level,
 * teacher-initiated restrictions). Message reuses the existing admin DM flow
 * (UserProfileModal's exact pattern: navigate to /chat?newId=).
 */
export function ModerationMenu({
    userId,
    fullName,
    isBanned,
    suspendedUntil,
    token,
    onDone,
    onEdit,
}: {
    userId: string;
    fullName: string;
    isBanned?: boolean;
    suspendedUntil?: string | null;
    token: string;
    onDone: () => void;
    onEdit?: () => void;
}) {
    const router = useRouter();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const confirm = useConfirm();
    const [open, setOpen] = useState(false);
    const [modal, setModal] = useState<"suspend" | "ban" | "delete" | null>(null);
    const [reason, setReason] = useState("");
    const [days, setDays] = useState("1");
    const [confirmName, setConfirmName] = useState("");
    const [loading, setLoading] = useState(false);

    const isCurrentlySuspended =
        !!suspendedUntil && new Date(suspendedUntil).getTime() > Date.now();

    const closeModal = () => {
        setModal(null);
        setReason("");
        setDays("1");
        setConfirmName("");
    };

    const handleSuspend = async () => {
        setLoading(true);
        try {
            const until = new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000).toISOString();
            const res = await apiFetch(`/admin/users/${userId}/suspend`, token, {
                method: "POST",
                body: JSON.stringify({ until, reason: reason || undefined }),
            });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Suspended", message: `${fullName} has been suspended.`, color: "yellow" });
            closeModal();
            onDone();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(false);
        }
    };

    const handleBan = async () => {
        setLoading(true);
        try {
            const res = await apiFetch(`/admin/users/${userId}/ban`, token, {
                method: "POST",
                body: JSON.stringify({ reason: reason || undefined }),
            });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Banned", message: `${fullName} has been banned.`, color: "red" });
            closeModal();
            onDone();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        setLoading(true);
        try {
            const res = await apiFetch(`/admin/users/${userId}`, token, {
                method: "DELETE",
                body: JSON.stringify({ confirm: true, reason: reason || undefined }),
            });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Deleted", message: `${fullName} has been deleted.`, color: "red" });
            closeModal();
            onDone();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(false);
        }
    };

    const handleReinstate = async () => {
        setLoading(true);
        try {
            const res = await apiFetch(`/admin/users/${userId}/reinstate`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Reinstated", message: `${fullName}'s access has been restored.`, color: "teal" });
            onDone();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setLoading(false);
        }
    };

    const handleResetTwoStep = async () => {
        if (!(await confirm({ title: "Turn off two-step sign-in", message: `Turn off two-step sign-in for ${fullName}? Make sure it is really them asking. They will be able to sign in with only their password.`, confirmLabel: "Turn off" }))) return;
        try {
            const res = await apiFetch(`/admin/users/${userId}/reset-two-step`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error);
            notifications.show({ message: res.removed ? `Two-step sign-in is off for ${fullName}.` : `${fullName} does not use two-step sign-in.`, color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const modalTitle = (label: string) => (
        <>
            {label} {fullName} <span className="font-mono text-xs font-normal" style={{ color: c.textMuted }}>[{shortId(userId)}]</span>
        </>
    );

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#11224E] transition-colors hover:border-[#11224E] dark:border-slate-600 dark:text-slate-200"
                aria-label={`Account actions for ${fullName}`}
            >
                Actions
            </button>

            <Modal opened={open} onClose={() => setOpen(false)} title={modalTitle("Account actions:")} placement="drawer" size="md">
                <div className="flex flex-col">
                    <ActionGroup title="Contact">
                        {onEdit && (
                            <ActionRow
                                icon={<Pencil1 size={16} />}
                                label="Edit details"
                                hint="Change name, contact details and profile fields."
                                onClick={() => { setOpen(false); onEdit(); }}
                            />
                        )}
                        <ActionRow
                            icon={<Comment1 size={16} />}
                            label="Message"
                            hint="Open a direct conversation with this user."
                            onClick={() => { setOpen(false); router.push(`/chat?newId=${userId}`); }}
                        />
                    </ActionGroup>

                    <ActionGroup title="Access">
                        {!isBanned && (
                            <ActionRow
                                icon={<ClockThree size={16} />}
                                label={isCurrentlySuspended ? "Update suspension" : "Suspend"}
                                hint="Block sign-in for a fixed number of days."
                                onClick={() => { setOpen(false); setModal("suspend"); }}
                            />
                        )}
                        <ActionRow
                            icon={<Locked3 size={16} />}
                            label="Turn off two-step sign-in"
                            hint="For someone who lost the phone with their code app."
                            onClick={() => { setOpen(false); handleResetTwoStep(); }}
                        />
                        {(isBanned || isCurrentlySuspended) && (
                            <ActionRow
                                icon={<RefreshCircle1Clockwise size={16} />}
                                label="Reinstate"
                                hint="Restore platform access immediately."
                                onClick={() => { setOpen(false); handleReinstate(); }}
                            />
                        )}
                        {!isBanned && (
                            <ActionRow
                                danger
                                icon={<Locked3 size={16} />}
                                label="Ban"
                                hint="Block all platform access until an admin reinstates the account."
                                onClick={() => { setOpen(false); setModal("ban"); }}
                            />
                        )}
                    </ActionGroup>

                    <ActionGroup title="Danger zone">
                        <ActionRow
                            danger
                            icon={<Trash1 size={16} />}
                            label="Delete account"
                            hint="Removes their login for good. Classes, recordings and history are kept."
                            onClick={() => { setOpen(false); setModal("delete"); }}
                        />
                    </ActionGroup>
                </div>
            </Modal>

            <Modal opened={modal === "suspend"} onClose={closeModal} title={modalTitle("Suspend")}>
                <div className="flex flex-col gap-4">
                    <div>
                        <p className="text-sm font-medium mb-1.5" style={{ color: c.textPrimary }}>Duration</p>
                        <SegmentedControl fullWidth value={days} onChange={setDays} data={SUSPEND_PRESETS} />
                    </div>
                    <Textarea
                        label="Reason (optional)"
                        placeholder="Why is this account being suspended?"
                        value={reason}
                        onChange={setReason}
                        minRows={3}
                    />
                    <div className="flex justify-end gap-2">
                        <Button variant="default" onClick={closeModal}>Cancel</Button>
                        <Button color="#CA8A04" loading={loading} onClick={handleSuspend}>Suspend</Button>
                    </div>
                </div>
            </Modal>

            <Modal opened={modal === "ban"} onClose={closeModal} title={modalTitle("Ban")}>
                <div className="flex flex-col gap-4">
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        This blocks all platform access immediately, until an admin reinstates the
                        account. This is separate from a teacher&apos;s subject-level restrictions.
                    </p>
                    <Textarea
                        label="Reason (optional)"
                        placeholder="Why is this account being banned?"
                        value={reason}
                        onChange={setReason}
                        minRows={3}
                    />
                    <div className="flex justify-end gap-2">
                        <Button variant="default" onClick={closeModal}>Cancel</Button>
                        <Button color="red" loading={loading} onClick={handleBan}>Ban Account</Button>
                    </div>
                </div>
            </Modal>

            <Modal opened={modal === "delete"} onClose={closeModal} title={modalTitle("Delete")}>
                <div className="flex flex-col gap-4">
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        This immediately deletes their login (Supabase account) and signs them out
                        everywhere - they cannot log back in, but their classes/recordings/chat/exam
                        history is kept. Their email becomes free for a brand-new signup. This cannot
                        be undone; there is no reinstate for a delete.
                    </p>
                    <Textarea
                        label="Reason (optional)"
                        placeholder="Why is this account being deleted?"
                        value={reason}
                        onChange={setReason}
                        minRows={3}
                    />
                    <div>
                        <p className="text-sm font-medium mb-1.5" style={{ color: c.textPrimary }}>
                            Type <span className="font-mono font-bold">{fullName}</span> to confirm
                        </p>
                        <Textarea minRows={1} value={confirmName} onChange={setConfirmName} placeholder={fullName} />
                    </div>
                    <div className="flex justify-end gap-2">
                        <Button variant="default" onClick={closeModal}>Cancel</Button>
                        <Button color="red" loading={loading} disabled={confirmName !== fullName} onClick={handleDelete}>
                            Delete Account
                        </Button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
