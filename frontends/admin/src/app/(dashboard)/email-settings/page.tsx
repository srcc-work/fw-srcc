"use client";
import { useScreen } from "@/hooks/useScreen";
import { Paged } from "@/components/ui/Pager";
import { useState } from "react";
import useSWR from "swr";
import { Tabs, Switch, TextInput, Select, Divider } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useNotifications } from "@/lib/toast";
import { Envelope1, Reload, Send1, RefreshCircle1Clockwise, ErrorCircle1, Check, UserMultiple1, Locked3, Trash1, User2, ChevronLeft, ChevronRight, Search1 } from "@tailgrids/icons";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";

const swrFetcher = async ([url, token]: [string, string]) =>
    apiFetch(url, token);

function formatDate(d: string | null) {
    if (!d) return "-";
    return new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

const EMAIL_TYPES = [
    { value: "signup_confirmation", label: "Signup Confirmation" },
    { value: "password_recovery", label: "Password Recovery" },
    { value: "magic_link", label: "Magic Link" },
    { value: "email_change", label: "Email Change" },
    { value: "invite", label: "Invite" },
];

function typeColor(t: string) {
    const map: Record<string, string> = {
        signup_confirmation: "#11224E",
        password_recovery: "#F87B1B",
        magic_link: "#11224E",
        email_change: "#059669",
        invite: "#f87b1b",
    };
    return map[t] || "#64748B";
}

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
    return (
        <span
            className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5 text-white"
            style={{ backgroundColor: color }}
        >
            {children}
        </span>
    );
}

function Alert({ children, color = "#CA8A04" }: { children: React.ReactNode; color?: string }) {
    return (
        <div className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm text-white" style={{ backgroundColor: color }}>
            <ErrorCircle1 size={16} className="shrink-0 mt-0.5" />
            <span>{children}</span>
        </div>
    );
}

export default function EmailSettingsPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const notifications = useNotifications();
    const [tab, setTab] = useState("settings");

    const { data: settingsData, isLoading: settingsLoading, mutate: mutateSettings } = useSWR(
        token ? ["/admin/email-settings", token] : null,
        swrFetcher,
    );
    const { data: logsData, isLoading: logsLoading, mutate: mutateLogs } = useSWR(
        token ? ["/admin/email-logs?limit=100", token] : null,
        swrFetcher,
        { keepPreviousData: true },
    );

    const s = settingsData?.settings;
    const logs: any[] = logsData?.logs || [];

    // Form state (mirrors settings row)
    const [saving, setSaving] = useState(false);
    const [autoConfirm, setAutoConfirm] = useState<boolean | null>(null);
    const [enableSignupConfirmation, setEnableSignupConfirmation] = useState<boolean | null>(null);
    const [enablePasswordRecovery, setEnablePasswordRecovery] = useState<boolean | null>(null);
    const [enableMagicLink, setEnableMagicLink] = useState<boolean | null>(null);
    const [enableEmailChange, setEnableEmailChange] = useState<boolean | null>(null);
    const [enableInvite, setEnableInvite] = useState<boolean | null>(null);
    const [smtpUser, setSmtpUser] = useState<string | null>(null);
    const [smtpSenderEmail, setSmtpSenderEmail] = useState<string | null>(null);
    const [smtpSenderName, setSmtpSenderName] = useState<string | null>(null);

    // Send email modal
    const [sendModal, setSendModal] = useScreen("send-email", false);
    const [sendType, setSendType] = useState("password_recovery");
    const [sendEmail, setSendEmail] = useState("");
    const [sending, setSending] = useState(false);

    // Bulk resend
    const [bulkSending, setBulkSending] = useState(false);

    // Read defaults from loaded settings
    const ac = autoConfirm ?? s?.autoConfirm ?? true;
    const esc = enableSignupConfirmation ?? s?.enableSignupConfirmation ?? false;
    const epr = enablePasswordRecovery ?? s?.enablePasswordRecovery ?? true;
    const eml = enableMagicLink ?? s?.enableMagicLink ?? false;
    const eec = enableEmailChange ?? s?.enableEmailChange ?? true;
    const ei = enableInvite ?? s?.enableInvite ?? false;

    const handleSave = async () => {
        setSaving(true);
        try {
            await apiFetch("/admin/email-settings", token, {
                method: "PATCH",
                body: JSON.stringify({
                    autoConfirm: ac,
                    enableSignupConfirmation: esc,
                    enablePasswordRecovery: epr,
                    enableMagicLink: eml,
                    enableEmailChange: eec,
                    enableInvite: ei,
                    smtpUser: smtpUser ?? s?.smtpUser,
                    smtpSenderEmail: smtpSenderEmail ?? s?.smtpSenderEmail,
                    smtpSenderName: smtpSenderName ?? s?.smtpSenderName,
                }),
            });
            await mutateSettings();
            notifications.show({ title: "Saved", message: "Email settings updated. GoTrue will apply on next request.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    const handleSendEmail = async () => {
        if (!sendEmail) return;
        setSending(true);
        try {
            const endpoint =
                sendType === "signup_confirmation" ? "/admin/email/resend-confirmation"
                : sendType === "invite" ? "/admin/email/invite"
                : "/admin/email/send-password-reset";
            await apiFetch(endpoint, token, {
                method: "POST",
                body: JSON.stringify({ email: sendEmail }),
            });
            notifications.show({ title: "Sent", message: `${sendType.replace(/_/g, " ")} email sent to ${sendEmail}`, color: "teal" });
            setSendModal(false);
            setSendEmail("");
            mutateLogs();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setSending(false);
        }
    };

    const handleBulkResend = async () => {
        setBulkSending(true);
        try {
            const res = await apiFetch("/admin/email/bulk-resend-teacher-confirmation", token, { method: "POST" });
            notifications.show({
                title: "Bulk resend complete",
                message: `Sent: ${res.sent}, Failed: ${res.failed}, Total: ${res.total}`,
                color: res.failed > 0 ? "orange" : "teal",
            });
            mutateLogs();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setBulkSending(false);
        }
    };

    // ── Users tab ──────────────────────────────────────────────────────────
    const [usersPage, setUsersPage] = useState(1);
    const [userSearch, setUserSearch] = useState("");
    const { data: usersData, isLoading: usersLoading, mutate: mutateUsers } = useSWR(
        token ? [`/admin/auth-users?page=${usersPage}&perPage=25`, token] : null,
        swrFetcher,
        { keepPreviousData: true },
    );
    const authUsers: any[] = usersData?.users || [];
    const filteredUsers = userSearch.trim()
        ? authUsers.filter((u) =>
              u.email?.toLowerCase().includes(userSearch.trim().toLowerCase()) ||
              u.fullName?.toLowerCase().includes(userSearch.trim().toLowerCase()),
          )
        : authUsers;

    const [actingUserId, setActingUserId] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleResetPassword = async (u: any) => {
        setActingUserId(u.id);
        try {
            await apiFetch("/admin/email/send-password-reset", token, {
                method: "POST",
                body: JSON.stringify({ email: u.email, userId: u.id }),
            });
            notifications.show({ title: "Sent", message: `Password reset email sent to ${u.email}`, color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setActingUserId(null);
        }
    };

    const handleConfirmEmail = async (u: any) => {
        setActingUserId(u.id);
        try {
            await apiFetch(`/admin/auth-users/${u.id}/confirm-email`, token, { method: "POST" });
            notifications.show({ title: "Confirmed", message: `${u.email}'s email marked confirmed.`, color: "teal" });
            mutateUsers();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setActingUserId(null);
        }
    };

    const handleToggleBan = async (u: any) => {
        setActingUserId(u.id);
        try {
            await apiFetch(`/admin/users/${u.id}/${u.isBanned ? "reinstate" : "ban"}`, token, { method: "POST" });
            notifications.show({ title: u.isBanned ? "Reinstated" : "Banned", message: `${u.email} has been ${u.isBanned ? "reinstated" : "banned"}.`, color: "teal" });
            mutateUsers();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setActingUserId(null);
        }
    };

    const handleDeleteConfirmed = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            const res = await apiFetch(`/admin/auth-users/${deleteTarget.id}`, token, {
                method: "DELETE",
                body: JSON.stringify({ confirm: true }),
            });
            notifications.show({
                title: "Deleted",
                message: res.warning || `${deleteTarget.label} has been deleted.`,
                color: res.warning ? "orange" : "teal",
            });
            setDeleteTarget(null);
            mutateUsers();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1280px] mx-auto">
                <p className="text-sm text-slate-500 mb-6">
                    Configure GoTrue mailer settings, manage every authenticated user directly (no SSH into
                    EC2/RDS needed), enable/disable email flows, and view send history.
                    SMTP password is managed via server environment - not stored here.
                </p>

                <Tabs
                    value={tab}
                    onChange={setTab}
                    className="mb-6"
                    items={[
                        { value: "settings", label: "Settings", icon: <Envelope1 size={15} /> },
                        { value: "users", label: "Users", icon: <UserMultiple1 size={15} /> },
                        { value: "history", label: `Send History${logs.length > 0 ? ` (${logs.length})` : ""}`, icon: <Reload size={15} /> },
                        { value: "actions", label: "Actions", icon: <Send1 size={15} /> },
                    ]}
                />

                {/* ── Settings Tab ───────────────────────────────── */}
                {tab === "settings" && (
                    settingsLoading ? (
                        <div className="flex justify-center py-12">
                            <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                        </div>
                    ) : (
                        <div className="flex flex-col gap-5">
                            {/* SMTP Section */}
                            <div className="rounded-2xl border p-5" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                                <p className="font-bold mb-1 text-[var(--text-primary)]">SMTP Configuration</p>
                                <p className="text-xs text-slate-500 mb-4">Gmail SMTP via App Password. Host/port locked. Password set on server only.</p>
                                <div className="flex flex-col gap-3">
                                    <div className="flex gap-3">
                                        <TextInput label="SMTP Host" value="smtp.gmail.com" disabled description="Fixed - Gmail SMTP" className="flex-1" />
                                        <TextInput label="SMTP Port" value="465" disabled description="Fixed - SSL" className="flex-1" />
                                    </div>
                                    <TextInput
                                        label="Auth User (Gmail account)"
                                        value={smtpUser ?? s?.smtpUser ?? ""}
                                        onChange={setSmtpUser}
                                        placeholder="smtp.user@example.com"
                                        description="The Gmail account used for SMTP auth"
                                    />
                                    <div className="flex gap-3">
                                        <TextInput
                                            label="Sender Email (FROM)"
                                            value={smtpSenderEmail ?? s?.smtpSenderEmail ?? ""}
                                            onChange={setSmtpSenderEmail}
                                            placeholder="noreply@srcc.example"
                                            description="Must be a verified 'Send mail as' alias"
                                            className="flex-1"
                                        />
                                        <TextInput
                                            label="Sender Display Name"
                                            value={smtpSenderName ?? s?.smtpSenderName ?? ""}
                                            onChange={setSmtpSenderName}
                                            placeholder="SRCC"
                                            className="flex-1"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Mailer Flags */}
                            <div className="rounded-2xl border p-5" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                                <p className="font-bold mb-1 text-[var(--text-primary)]">Mailer Flags</p>
                                <p className="text-xs text-slate-500 mb-4">
                                    When <strong>Auto-confirm</strong> is ON, new users are signed in immediately without an email verification step.
                                    Turn it OFF to require users to verify their email before their first login.
                                </p>

                                <div className="flex flex-col gap-4">
                                    <Switch
                                        label="Auto-confirm new users (skip email verification)"
                                        description="GOTRUE_MAILER_AUTOCONFIRM - default ON"
                                        checked={ac}
                                        onChange={setAutoConfirm}
                                    />
                                    <Divider />
                                    <Switch
                                        label="Send signup confirmation email"
                                        description="GoTrue sends a verify-email link on signup"
                                        checked={esc}
                                        onChange={setEnableSignupConfirmation}
                                    />
                                    <Switch
                                        label="Enable password recovery emails"
                                        description="Users can trigger forgot-password from login"
                                        checked={epr}
                                        onChange={setEnablePasswordRecovery}
                                    />
                                    <Switch
                                        label="Enable magic link login"
                                        description="Passwordless one-click login via email"
                                        checked={eml}
                                        onChange={setEnableMagicLink}
                                    />
                                    <Switch
                                        label="Enable email change confirmation"
                                        description="Send confirmation when a user changes their email"
                                        checked={eec}
                                        onChange={setEnableEmailChange}
                                    />
                                    <Switch
                                        label="Enable user invites"
                                        description="Admin can send invite links to new users"
                                        checked={ei}
                                        onChange={setEnableInvite}
                                    />
                                </div>
                            </div>

                            <Alert>
                                GoTrue reads these settings as environment variables. After saving, <strong>re-deploy GoTrue</strong> from the Platform Status page or SSH to apply changes.
                                The flags stored here are the source of truth for what to set on next deploy.
                            </Alert>

                            <Button onClick={handleSave} loading={saving} leftSection={<Check size={16} />} className="w-fit">
                                Save settings
                            </Button>
                        </div>
                    )
                )}

                {/* ── Users Tab ──────────────────────────────────── */}
                {tab === "users" && (
                    <div>
                        <p className="text-sm text-slate-500 mb-4">
                            Every authenticated user (from GoTrue), cross-referenced against app profiles/roles.
                            Full control here so you never need EC2/RDS access for a user-account change.
                        </p>
                        <TextInput
                            placeholder="Search by name or email…"
                            leftSection={<Search1 size={15} />}
                            value={userSearch}
                            onChange={setUserSearch}
                            className="mb-4"
                        />
                        {usersLoading && !usersData ? (
                            <div className="flex justify-center py-12">
                                <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                            </div>
                        ) : (
                            <>
                                <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--border)", minWidth: 800 }}>
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b text-left" style={{ borderColor: "var(--border)" }}>
                                                <th className="px-4 py-3 font-medium text-slate-500">User</th>
                                                <th className="px-4 py-3 font-medium text-slate-500">Roles</th>
                                                <th className="px-4 py-3 font-medium text-slate-500">Created</th>
                                                <th className="px-4 py-3 font-medium text-slate-500">Last sign-in</th>
                                                <th className="px-4 py-3 font-medium text-slate-500">Status</th>
                                                <th className="px-4 py-3 font-medium text-slate-500 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredUsers.map((u) => (
                                                <tr key={u.id} className="border-b last:border-0 hover:bg-slate-50" style={{ borderColor: "var(--border)" }}>
                                                    <td className="px-4 py-3">
                                                        <p className="font-medium">{u.fullName || "-"}</p>
                                                        <p className="text-xs text-slate-500">{u.email}</p>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        {u.roles.length > 0 ? (
                                                            <div className="flex flex-wrap gap-1">
                                                                {u.roles.map((r: string) => (
                                                                    <Badge key={r} color="#11224E">{r}</Badge>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <Badge color="#64748B">No app profile</Badge>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                                                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(u.lastSignInAt)}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex flex-wrap gap-1">
                                                            {!u.emailConfirmedAt && <Badge color="#F87B1B">Unconfirmed</Badge>}
                                                            {u.isBanned && <Badge color="#DC2626">Banned</Badge>}
                                                            {u.suspendedUntil && new Date(u.suspendedUntil) > new Date() && <Badge color="#CA8A04">Suspended</Badge>}
                                                            {u.emailConfirmedAt && !u.isBanned && !u.suspendedUntil && <Badge color="#059669">Active</Badge>}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center justify-end gap-1">
                                                            <Tooltip label="Send password reset">
                                                                <button type="button" disabled={actingUserId === u.id} onClick={() => handleResetPassword(u)} className="rounded-lg p-1.5 hover:bg-slate-100" style={{ color: "#11224E" }}>
                                                                    <Locked3 size={15} />
                                                                </button>
                                                            </Tooltip>
                                                            {!u.emailConfirmedAt && (
                                                                <Tooltip label="Manually confirm email">
                                                                    <button type="button" disabled={actingUserId === u.id} onClick={() => handleConfirmEmail(u)} className="rounded-lg p-1.5 hover:bg-slate-100" style={{ color: "#059669" }}>
                                                                        <Envelope1 size={15} />
                                                                    </button>
                                                                </Tooltip>
                                                            )}
                                                            {u.hasAppProfile && (
                                                                <Tooltip label={u.isBanned ? "Reinstate account" : "Ban account"}>
                                                                    <button type="button" disabled={actingUserId === u.id} onClick={() => handleToggleBan(u)} className="rounded-lg p-1.5 hover:bg-slate-100" style={{ color: u.isBanned ? "#059669" : "#F87B1B" }}>
                                                                        {u.isBanned ? <User2 size={15} /> : <Locked3 size={15} />}
                                                                    </button>
                                                                </Tooltip>
                                                            )}
                                                            <Tooltip label="Delete user permanently">
                                                                <button type="button" onClick={() => setDeleteTarget({ id: u.id, label: u.fullName || u.email })} className="rounded-lg p-1.5 hover:bg-slate-100" style={{ color: "#DC2626" }}>
                                                                    <Trash1 size={15} />
                                                                </button>
                                                            </Tooltip>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                            {filteredUsers.length === 0 && (
                                                <tr>
                                                    <td colSpan={6} className="text-center text-sm text-slate-500 py-6">No users found.</td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="flex items-center justify-between mt-4">
                                    <span className="text-xs text-slate-500">Page {usersPage}</span>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            leftSection={<ChevronLeft size={14} />}
                                            disabled={usersPage <= 1}
                                            onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                                        >
                                            Previous
                                        </Button>
                                        <Button
                                            size="xs"
                                            variant="outline"
                                            disabled={!usersData?.hasMore}
                                            onClick={() => setUsersPage((p) => p + 1)}
                                        >
                                            Next
                                            <ChevronRight size={14} />
                                        </Button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                )}

                {/* ── History Tab ────────────────────────────────── */}
                {tab === "history" && (
                    <div>
                        <div className="flex items-center justify-between mb-4">
                            <span className="text-sm text-slate-500">Last 100 admin-triggered emails</span>
                            <button type="button" onClick={() => mutateLogs()} title="Refresh" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                                <RefreshCircle1Clockwise size={16} />
                            </button>
                        </div>
                        {logsLoading ? (
                            <div className="flex justify-center py-12">
                                <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                            </div>
                        ) : logs.length === 0 ? (
                            <div className="rounded-2xl border p-8 text-center" style={{ borderColor: "var(--border)" }}>
                                <p className="text-sm text-slate-500">No email logs yet.</p>
                            </div>
                        ) : (
                            <Paged rows={logs} size={20}>{(logs) => (
                            <div className="rounded-2xl border overflow-hidden" style={{ borderColor: "var(--border)" }}>
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b text-left" style={{ borderColor: "var(--border)" }}>
                                            <th className="px-4 py-3 font-medium text-slate-500">Type</th>
                                            <th className="px-4 py-3 font-medium text-slate-500">Recipient</th>
                                            <th className="px-4 py-3 font-medium text-slate-500">Status</th>
                                            <th className="px-4 py-3 font-medium text-slate-500">Triggered By</th>
                                            <th className="px-4 py-3 font-medium text-slate-500">Sent At</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {logs.map((log) => (
                                            <tr key={log.id} className="border-b last:border-0 odd:bg-slate-50/50" style={{ borderColor: "var(--border)" }}>
                                                <td className="px-4 py-3">
                                                    <Badge color={typeColor(log.type)}>{log.type.replace(/_/g, " ")}</Badge>
                                                </td>
                                                <td className="px-4 py-3">{log.recipientEmail}</td>
                                                <td className="px-4 py-3">
                                                    <Badge color={log.status === "sent" ? "#059669" : "#DC2626"}>{log.status}</Badge>
                                                    {log.errorMessage && (
                                                        <Tooltip label={log.errorMessage}>
                                                            <p className="text-xs mt-0.5 cursor-help" style={{ color: "#DC2626" }}>⚠ {log.errorMessage.slice(0, 30)}…</p>
                                                        </Tooltip>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-xs text-slate-500">{log.triggeredByEmail || "system"}</td>
                                                <td className="px-4 py-3 text-xs text-slate-500">{formatDate(log.sentAt)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            )}</Paged>
                        )}
                    </div>
                )}

                {/* ── Actions Tab ────────────────────────────────── */}
                {tab === "actions" && (
                    <div className="flex flex-col gap-5">
                        {/* Bulk resend for teachers */}
                        <div className="rounded-2xl border p-5" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: "#2563EB1A", color: "#11224E" }}>
                                    <UserMultiple1 size={20} />
                                </div>
                                <div>
                                    <p className="font-semibold text-[var(--text-primary)]">Resend Teacher Confirmation Emails</p>
                                    <p className="text-xs text-slate-500">Sends signup confirmation to all teachers with unverified emails</p>
                                </div>
                            </div>
                            <Alert color="#11224E">
                                This sends a verification link to every teacher who hasn't confirmed their email yet.
                                Safe to run multiple times - GoTrue deduplicates.
                            </Alert>
                            <Button onClick={handleBulkResend} loading={bulkSending} leftSection={<Send1 size={16} />} variant="outline" className="mt-4">
                                Resend to all unverified teachers
                            </Button>
                        </div>

                        {/* Manual single-user email */}
                        <div className="rounded-2xl border p-5" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                            <div className="flex items-center gap-3 mb-4">
                                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: "#7C3AED1A", color: "#11224E" }}>
                                    <Send1 size={20} />
                                </div>
                                <div>
                                    <p className="font-semibold text-[var(--text-primary)]">Send Email to Specific User</p>
                                    <p className="text-xs text-slate-500">Trigger any GoTrue email flow for a specific address</p>
                                </div>
                            </div>
                            <Button onClick={() => setSendModal(true)} leftSection={<Send1 size={16} />} variant="outline">
                                Send email…
                            </Button>
                        </div>

                        <Modal opened={sendModal} onClose={() => setSendModal(false)} title="Send Email" size="480px">
                            <div className="flex flex-col gap-3">
                                <Select
                                    label="Email type"
                                    data={EMAIL_TYPES}
                                    value={sendType}
                                    onChange={(v) => setSendType(v || "password_recovery")}
                                />
                                <TextInput
                                    label="Recipient email"
                                    placeholder="user@example.com"
                                    value={sendEmail}
                                    onChange={setSendEmail}
                                    type="email"
                                />
                                <Button onClick={handleSendEmail} loading={sending} fullWidth leftSection={<Send1 size={16} />}>
                                    Send
                                </Button>
                            </div>
                        </Modal>
                    </div>
                )}

                <ConfirmModal
                    opened={!!deleteTarget}
                    onClose={() => setDeleteTarget(null)}
                    title="Delete user permanently?"
                    message={`This permanently deletes ${deleteTarget?.label}'s login and app data. This cannot be undone.`}
                    confirmLabel="Delete"
                    danger
                    loading={deleting}
                    onConfirm={handleDeleteConfirmed}
                />
            </div>
        </div>
    );
}
