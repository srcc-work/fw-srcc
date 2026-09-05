"use client";
import { useState } from "react";
import useSWR from "swr";
import {
    PageShell,
} from "@/components/PageShell";
import {
    Tabs,
    Switch,
    TextInput,
    NumberInput,
    Button,
    Paper,
    Stack,
    Group,
    Text,
    Badge,
    Textarea,
    Loader,
    Alert,
    Table,
    ActionIcon,
    Tooltip,
    Modal,
    Select,
    Divider,
    ThemeIcon,
} from "@mantine/core";
import {
    IconMailCog,
    IconHistory,
    IconSend,
    IconRefresh,
    IconAlertCircle,
    IconCheck,
    IconMailFast,
    IconUsers,
    IconLockPassword,
    IconTrash,
    IconBan,
    IconUserCheck,
    IconMailCheck,
    IconChevronLeft,
    IconChevronRight,
    IconSearch,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

const swrFetcher = async ([url, token]: [string, string]) =>
    apiFetch(url, token);

function formatDate(d: string | null) {
    if (!d) return "—";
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
        signup_confirmation: "blue",
        password_recovery: "orange",
        magic_link: "violet",
        email_change: "teal",
        invite: "grape",
    };
    return map[t] || "gray";
}

export default function EmailSettingsPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";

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
    const [sendModal, setSendModal] = useState(false);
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
            notifications.show({ title: "Saved", message: "Email settings updated. GoTrue will apply on next request.", color: "teal", icon: <IconCheck size={16} /> });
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
            notifications.show({ title: "Sent", message: `${sendType.replace(/_/g, " ")} email sent to ${sendEmail}`, color: "teal", icon: <IconCheck size={16} /> });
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
                icon: <IconCheck size={16} />,
                autoClose: 8000,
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
            notifications.show({ title: "Sent", message: `Password reset email sent to ${u.email}`, color: "teal", icon: <IconCheck size={16} /> });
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
            notifications.show({ title: "Confirmed", message: `${u.email}'s email marked confirmed.`, color: "teal", icon: <IconCheck size={16} /> });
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
            notifications.show({ title: u.isBanned ? "Reinstated" : "Banned", message: `${u.email} has been ${u.isBanned ? "reinstated" : "banned"}.`, color: "teal", icon: <IconCheck size={16} /> });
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
                icon: <IconCheck size={16} />,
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
        <PageShell title="GoTrue Settings" icon={<IconMailCog size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[1100px] mx-auto">
                <Text size="sm" c="dimmed" mb="lg">
                    Configure GoTrue mailer settings, manage every authenticated user directly (no SSH into
                    EC2/RDS needed), enable/disable email flows, and view send history.
                    SMTP password is managed via server environment — not stored here.
                </Text>

                <Tabs defaultValue="settings" variant="pills" radius="md">
                    <Tabs.List mb="lg">
                        <Tabs.Tab value="settings" leftSection={<IconMailCog size={15} />}>
                            Settings
                        </Tabs.Tab>
                        <Tabs.Tab value="users" leftSection={<IconUsers size={15} />}>
                            Users
                        </Tabs.Tab>
                        <Tabs.Tab value="history" leftSection={<IconHistory size={15} />}>
                            Send History
                            {logs.length > 0 && (
                                <Badge size="xs" ml={6} variant="light" color="gray">{logs.length}</Badge>
                            )}
                        </Tabs.Tab>
                        <Tabs.Tab value="actions" leftSection={<IconSend size={15} />}>
                            Actions
                        </Tabs.Tab>
                    </Tabs.List>

                    {/* ── Settings Tab ───────────────────────────────── */}
                    <Tabs.Panel value="settings">
                        {settingsLoading ? (
                            <div className="flex justify-center py-12"><Loader size="sm" color="blue" /></div>
                        ) : (
                            <Stack gap="lg">
                                {/* SMTP Section */}
                                <Paper withBorder p="lg" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                                    <Text fw={700} mb="xs" className="text-[var(--text-primary)]">SMTP Configuration</Text>
                                    <Text size="xs" c="dimmed" mb="md">Gmail SMTP via App Password. Host/port locked. Password set on server only.</Text>
                                    <Stack gap="sm">
                                        <Group grow>
                                            <TextInput
                                                label="SMTP Host"
                                                value="smtp.gmail.com"
                                                disabled
                                                description="Fixed — Gmail SMTP"
                                            />
                                            <TextInput
                                                label="SMTP Port"
                                                value="465"
                                                disabled
                                                description="Fixed — SSL"
                                            />
                                        </Group>
                                        <TextInput
                                            label="Auth User (Gmail account)"
                                            defaultValue={s?.smtpUser}
                                            onChange={(e) => setSmtpUser(e.currentTarget.value)}
                                            placeholder="flextudy.official@gmail.com"
                                            description="The Gmail account used for SMTP auth"
                                        />
                                        <Group grow>
                                            <TextInput
                                                label="Sender Email (FROM)"
                                                defaultValue={s?.smtpSenderEmail}
                                                onChange={(e) => setSmtpSenderEmail(e.currentTarget.value)}
                                                placeholder="noreply@flextudy.in"
                                                description="Must be a verified 'Send mail as' alias"
                                            />
                                            <TextInput
                                                label="Sender Display Name"
                                                defaultValue={s?.smtpSenderName}
                                                onChange={(e) => setSmtpSenderName(e.currentTarget.value)}
                                                placeholder="Flextudy"
                                            />
                                        </Group>
                                    </Stack>
                                </Paper>

                                {/* Mailer Flags */}
                                <Paper withBorder p="lg" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                                    <Text fw={700} mb="xs" className="text-[var(--text-primary)]">Mailer Flags</Text>
                                    <Text size="xs" c="dimmed" mb="lg">
                                        When <strong>Auto-confirm</strong> is ON, new users are signed in immediately without an email verification step.
                                        Turn it OFF to require users to verify their email before their first login.
                                    </Text>

                                    <Stack gap="md">
                                        <Switch
                                            size="md"
                                            label="Auto-confirm new users (skip email verification)"
                                            description="GOTRUE_MAILER_AUTOCONFIRM — default ON"
                                            checked={ac}
                                            onChange={(e) => setAutoConfirm(e.currentTarget.checked)}
                                            color="teal"
                                        />
                                        <Divider />
                                        <Switch
                                            size="md"
                                            label="Send signup confirmation email"
                                            description="GoTrue sends a verify-email link on signup"
                                            checked={esc}
                                            onChange={(e) => setEnableSignupConfirmation(e.currentTarget.checked)}
                                        />
                                        <Switch
                                            size="md"
                                            label="Enable password recovery emails"
                                            description="Users can trigger forgot-password from login"
                                            checked={epr}
                                            onChange={(e) => setEnablePasswordRecovery(e.currentTarget.checked)}
                                        />
                                        <Switch
                                            size="md"
                                            label="Enable magic link login"
                                            description="Passwordless one-click login via email"
                                            checked={eml}
                                            onChange={(e) => setEnableMagicLink(e.currentTarget.checked)}
                                        />
                                        <Switch
                                            size="md"
                                            label="Enable email change confirmation"
                                            description="Send confirmation when a user changes their email"
                                            checked={eec}
                                            onChange={(e) => setEnableEmailChange(e.currentTarget.checked)}
                                        />
                                        <Switch
                                            size="md"
                                            label="Enable user invites"
                                            description="Admin can send invite links to new users"
                                            checked={ei}
                                            onChange={(e) => setEnableInvite(e.currentTarget.checked)}
                                        />
                                    </Stack>
                                </Paper>

                                <Alert icon={<IconAlertCircle size={16} />} color="yellow" radius="md">
                                    GoTrue reads these settings as environment variables. After saving, <strong>re-deploy GoTrue</strong> from the Platform Status page or SSH to apply changes.
                                    The flags stored here are the source of truth for what to set on next deploy.
                                </Alert>

                                <Button
                                    onClick={handleSave}
                                    loading={saving}
                                    color="var(--primary)"
                                    radius="md"
                                    size="md"
                                    leftSection={<IconCheck size={16} />}
                                >
                                    Save settings
                                </Button>
                            </Stack>
                        )}
                    </Tabs.Panel>

                    {/* ── Users Tab ──────────────────────────────────── */}
                    <Tabs.Panel value="users">
                        <Text size="sm" c="dimmed" mb="md">
                            Every authenticated user (from GoTrue), cross-referenced against app profiles/roles.
                            Full control here so you never need EC2/RDS access for a user-account change.
                        </Text>
                        <TextInput
                            placeholder="Search by name or email…"
                            leftSection={<IconSearch size={15} />}
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.currentTarget.value)}
                            mb="md"
                            radius={radii.md}
                        />
                        {usersLoading && !usersData ? (
                            <div className="flex justify-center py-12"><Loader size="sm" color="blue" /></div>
                        ) : (
                            <>
                                <Table.ScrollContainer minWidth={800}>
                                    <Table verticalSpacing="sm" highlightOnHover>
                                        <Table.Thead>
                                            <Table.Tr>
                                                <Table.Th>User</Table.Th>
                                                <Table.Th>Roles</Table.Th>
                                                <Table.Th>Created</Table.Th>
                                                <Table.Th>Last sign-in</Table.Th>
                                                <Table.Th>Status</Table.Th>
                                                <Table.Th style={{ textAlign: "right" }}>Actions</Table.Th>
                                            </Table.Tr>
                                        </Table.Thead>
                                        <Table.Tbody>
                                            {filteredUsers.map((u) => (
                                                <Table.Tr key={u.id}>
                                                    <Table.Td>
                                                        <Text size="sm" fw={500}>{u.fullName || "—"}</Text>
                                                        <Text size="xs" c="dimmed">{u.email}</Text>
                                                    </Table.Td>
                                                    <Table.Td>
                                                        {u.roles.length > 0 ? (
                                                            <Group gap={4}>
                                                                {u.roles.map((r: string) => (
                                                                    <Badge key={r} size="xs" variant="light" color="blue">{r}</Badge>
                                                                ))}
                                                            </Group>
                                                        ) : (
                                                            <Badge size="xs" variant="light" color="gray">No app profile</Badge>
                                                        )}
                                                    </Table.Td>
                                                    <Table.Td><Text size="xs" c="dimmed">{formatDate(u.createdAt)}</Text></Table.Td>
                                                    <Table.Td><Text size="xs" c="dimmed">{formatDate(u.lastSignInAt)}</Text></Table.Td>
                                                    <Table.Td>
                                                        <Group gap={4}>
                                                            {!u.emailConfirmedAt && <Badge size="xs" color="orange" variant="light">Unconfirmed</Badge>}
                                                            {u.isBanned && <Badge size="xs" color="red" variant="light">Banned</Badge>}
                                                            {u.suspendedUntil && new Date(u.suspendedUntil) > new Date() && <Badge size="xs" color="yellow" variant="light">Suspended</Badge>}
                                                            {u.emailConfirmedAt && !u.isBanned && !u.suspendedUntil && <Badge size="xs" color="teal" variant="light">Active</Badge>}
                                                        </Group>
                                                    </Table.Td>
                                                    <Table.Td>
                                                        <Group gap={4} justify="flex-end" wrap="nowrap">
                                                            <Tooltip label="Send password reset">
                                                                <ActionIcon variant="light" color="blue" loading={actingUserId === u.id} onClick={() => handleResetPassword(u)}>
                                                                    <IconLockPassword size={15} />
                                                                </ActionIcon>
                                                            </Tooltip>
                                                            {!u.emailConfirmedAt && (
                                                                <Tooltip label="Manually confirm email">
                                                                    <ActionIcon variant="light" color="teal" loading={actingUserId === u.id} onClick={() => handleConfirmEmail(u)}>
                                                                        <IconMailCheck size={15} />
                                                                    </ActionIcon>
                                                                </Tooltip>
                                                            )}
                                                            {u.hasAppProfile && (
                                                                <Tooltip label={u.isBanned ? "Reinstate account" : "Ban account"}>
                                                                    <ActionIcon variant="light" color={u.isBanned ? "green" : "orange"} loading={actingUserId === u.id} onClick={() => handleToggleBan(u)}>
                                                                        {u.isBanned ? <IconUserCheck size={15} /> : <IconBan size={15} />}
                                                                    </ActionIcon>
                                                                </Tooltip>
                                                            )}
                                                            <Tooltip label="Delete user permanently">
                                                                <ActionIcon variant="light" color="red" onClick={() => setDeleteTarget({ id: u.id, label: u.fullName || u.email })}>
                                                                    <IconTrash size={15} />
                                                                </ActionIcon>
                                                            </Tooltip>
                                                        </Group>
                                                    </Table.Td>
                                                </Table.Tr>
                                            ))}
                                            {filteredUsers.length === 0 && (
                                                <Table.Tr>
                                                    <Table.Td colSpan={6}>
                                                        <Text size="sm" c="dimmed" ta="center" py="lg">No users found.</Text>
                                                    </Table.Td>
                                                </Table.Tr>
                                            )}
                                        </Table.Tbody>
                                    </Table>
                                </Table.ScrollContainer>
                                <Group justify="space-between" mt="md">
                                    <Text size="xs" c="dimmed">Page {usersPage}</Text>
                                    <Group gap="xs">
                                        <Button
                                            size="xs"
                                            variant="light"
                                            leftSection={<IconChevronLeft size={14} />}
                                            disabled={usersPage <= 1}
                                            onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                                        >
                                            Previous
                                        </Button>
                                        <Button
                                            size="xs"
                                            variant="light"
                                            rightSection={<IconChevronRight size={14} />}
                                            disabled={!usersData?.hasMore}
                                            onClick={() => setUsersPage((p) => p + 1)}
                                        >
                                            Next
                                        </Button>
                                    </Group>
                                </Group>
                            </>
                        )}
                    </Tabs.Panel>

                    {/* ── History Tab ────────────────────────────────── */}
                    <Tabs.Panel value="history">
                        <Group justify="space-between" mb="md">
                            <Text size="sm" c="dimmed">Last 100 admin-triggered emails</Text>
                            <ActionIcon variant="subtle" onClick={() => mutateLogs()} title="Refresh">
                                <IconRefresh size={16} />
                            </ActionIcon>
                        </Group>
                        {logsLoading ? (
                            <div className="flex justify-center py-12"><Loader size="sm" /></div>
                        ) : logs.length === 0 ? (
                            <Paper withBorder p="xl" radius={radii.lg} style={{ borderColor: "var(--border)" }}>
                                <Text ta="center" c="dimmed" size="sm">No email logs yet.</Text>
                            </Paper>
                        ) : (
                            <Paper withBorder radius={radii.lg} style={{ borderColor: "var(--border)", overflow: "hidden" }}>
                                <Table striped highlightOnHover withColumnBorders={false}>
                                    <Table.Thead>
                                        <Table.Tr>
                                            <Table.Th>Type</Table.Th>
                                            <Table.Th>Recipient</Table.Th>
                                            <Table.Th>Status</Table.Th>
                                            <Table.Th>Triggered By</Table.Th>
                                            <Table.Th>Sent At</Table.Th>
                                        </Table.Tr>
                                    </Table.Thead>
                                    <Table.Tbody>
                                        {logs.map((log) => (
                                            <Table.Tr key={log.id}>
                                                <Table.Td>
                                                    <Badge size="sm" color={typeColor(log.type)} variant="light">
                                                        {log.type.replace(/_/g, " ")}
                                                    </Badge>
                                                </Table.Td>
                                                <Table.Td>
                                                    <Text size="sm">{log.recipientEmail}</Text>
                                                </Table.Td>
                                                <Table.Td>
                                                    <Badge size="sm" color={log.status === "sent" ? "teal" : "red"} variant="light">
                                                        {log.status}
                                                    </Badge>
                                                    {log.errorMessage && (
                                                        <Tooltip label={log.errorMessage} withArrow>
                                                            <Text size="xs" c="red" style={{ cursor: "help" }}>⚠ {log.errorMessage.slice(0, 30)}…</Text>
                                                        </Tooltip>
                                                    )}
                                                </Table.Td>
                                                <Table.Td>
                                                    <Text size="xs" c="dimmed">{log.triggeredByEmail || "system"}</Text>
                                                </Table.Td>
                                                <Table.Td>
                                                    <Text size="xs" c="dimmed">{formatDate(log.sentAt)}</Text>
                                                </Table.Td>
                                            </Table.Tr>
                                        ))}
                                    </Table.Tbody>
                                </Table>
                            </Paper>
                        )}
                    </Tabs.Panel>

                    {/* ── Actions Tab ────────────────────────────────── */}
                    <Tabs.Panel value="actions">
                        <Stack gap="lg">
                            {/* Bulk resend for teachers */}
                            <Paper withBorder p="lg" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                                <Group gap="md" mb="xs">
                                    <ThemeIcon size={40} radius="md" color="blue" variant="light">
                                        <IconUsers size={20} />
                                    </ThemeIcon>
                                    <div>
                                        <Text fw={600} className="text-[var(--text-primary)]">Resend Teacher Confirmation Emails</Text>
                                        <Text size="xs" c="dimmed">Sends signup confirmation to all teachers with unverified emails</Text>
                                    </div>
                                </Group>
                                <Alert icon={<IconAlertCircle size={14} />} color="blue" variant="light" radius="md" mb="md">
                                    This sends a verification link to every teacher who hasn't confirmed their email yet.
                                    Safe to run multiple times — GoTrue deduplicates.
                                </Alert>
                                <Button
                                    onClick={handleBulkResend}
                                    loading={bulkSending}
                                    leftSection={<IconMailFast size={16} />}
                                    variant="light"
                                    color="blue"
                                >
                                    Resend to all unverified teachers
                                </Button>
                            </Paper>

                            {/* Manual single-user email */}
                            <Paper withBorder p="lg" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                                <Group gap="md" mb="md">
                                    <ThemeIcon size={40} radius="md" color="violet" variant="light">
                                        <IconSend size={20} />
                                    </ThemeIcon>
                                    <div>
                                        <Text fw={600} className="text-[var(--text-primary)]">Send Email to Specific User</Text>
                                        <Text size="xs" c="dimmed">Trigger any GoTrue email flow for a specific address</Text>
                                    </div>
                                </Group>
                                <Button
                                    onClick={() => setSendModal(true)}
                                    leftSection={<IconSend size={16} />}
                                    variant="light"
                                    color="violet"
                                >
                                    Send email…
                                </Button>
                            </Paper>
                        </Stack>

                        <Modal
                            opened={sendModal}
                            onClose={() => setSendModal(false)}
                            title="Send Email"
                            radius="lg"
                        >
                            <Stack gap="md">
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
                                    onChange={(e) => setSendEmail(e.currentTarget.value)}
                                    type="email"
                                />
                                <Button
                                    onClick={handleSendEmail}
                                    loading={sending}
                                    fullWidth
                                    leftSection={<IconSend size={16} />}
                                >
                                    Send
                                </Button>
                            </Stack>
                        </Modal>
                    </Tabs.Panel>
                </Tabs>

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
        </PageShell>
    );
}
