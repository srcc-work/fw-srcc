"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import {
    MenuKebab1,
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
import { useNotifications } from "@/lib/toast";

const SUSPEND_PRESETS = [
    { label: "1 day", value: "1" },
    { label: "3 days", value: "3" },
    { label: "7 days", value: "7" },
    { label: "30 days", value: "30" },
];

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <button
            type="button"
            onClick={onClick}
            className="w-full flex items-center gap-2 text-sm px-3 py-2 text-left hover:opacity-75"
            style={{ color: danger ? colors.danger : c.textPrimary }}
        >
            {children}
        </button>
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
    const [open, setOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [modal, setModal] = useState<"suspend" | "ban" | "delete" | null>(null);
    const [reason, setReason] = useState("");
    const [days, setDays] = useState("1");
    const [confirmName, setConfirmName] = useState("");
    const [loading, setLoading] = useState(false);

    // Menu is portaled to document.body (see render below) so it isn't a DOM
    // descendant of ManagementTable's `overflow-x-auto` wrapper - that wrapper
    // forces overflow-y to auto too per CSS spec (an axis can't stay auto-
    // scrolling while the other is truly visible), which was clipping/
    // scrolling this menu instead of letting it float freely over the table.
    useEffect(() => {
        if (!open) return;
        const updatePos = () => {
            const r = buttonRef.current?.getBoundingClientRect();
            if (!r) return;
            setMenuPos({ top: r.bottom + 4, right: window.innerWidth - r.right });
        };
        updatePos();
        function onDocClick(e: MouseEvent) {
            const target = e.target as Node;
            if (buttonRef.current?.contains(target)) return;
            if (menuRef.current?.contains(target)) return;
            setOpen(false);
        }
        document.addEventListener("mousedown", onDocClick);
        window.addEventListener("scroll", updatePos, true);
        window.addEventListener("resize", updatePos);
        return () => {
            document.removeEventListener("mousedown", onDocClick);
            window.removeEventListener("scroll", updatePos, true);
            window.removeEventListener("resize", updatePos);
        };
    }, [open]);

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

    const modalTitle = (label: string) => (
        <>
            {label} {fullName} <span className="font-mono text-xs font-normal" style={{ color: c.textMuted }}>[{shortId(userId)}]</span>
        </>
    );

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="rounded-lg p-1.5 hover:opacity-75"
                style={{ backgroundColor: `${c.textMuted}1A`, color: c.textMuted }}
                aria-label="Moderation actions"
            >
                <MenuKebab1 size={16} />
            </button>
            {open && menuPos && createPortal(
                <div
                    ref={menuRef}
                    className="fixed w-48 rounded-lg shadow-lg overflow-hidden py-1 z-50"
                    style={{ top: menuPos.top, right: menuPos.right, backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}
                >
                    {onEdit && (
                        <MenuItem onClick={() => { setOpen(false); onEdit(); }}>
                            <Pencil1 size={14} /> Edit
                        </MenuItem>
                    )}
                    <MenuItem onClick={() => { setOpen(false); router.push(`/chat?newId=${userId}`); }}>
                        <Comment1 size={14} /> Message
                    </MenuItem>
                    {!isBanned && (
                        <MenuItem onClick={() => { setOpen(false); setModal("suspend"); }}>
                            <ClockThree size={14} /> {isCurrentlySuspended ? "Update suspension" : "Suspend"}
                        </MenuItem>
                    )}
                    {!isBanned && (
                        <MenuItem danger onClick={() => { setOpen(false); setModal("ban"); }}>
                            <Locked3 size={14} /> Ban
                        </MenuItem>
                    )}
                    {(isBanned || isCurrentlySuspended) && (
                        <MenuItem onClick={() => { setOpen(false); handleReinstate(); }}>
                            <RefreshCircle1Clockwise size={14} /> Reinstate
                        </MenuItem>
                    )}
                    <hr className="my-1" style={{ borderColor: c.border }} />
                    <MenuItem danger onClick={() => { setOpen(false); setModal("delete"); }}>
                        <Trash1 size={14} /> Delete
                    </MenuItem>
                </div>,
                document.body,
            )}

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
                        account. This is separate from a teacher&apos;s course-level restrictions.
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
