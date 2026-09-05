"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Menu,
    ActionIcon,
    Modal,
    Stack,
    Textarea,
    Button,
    Text,
    SegmentedControl,
    Group,
} from "@mantine/core";
import {
    IconDotsVertical,
    IconMessageCircle,
    IconClockPause,
    IconBan,
    IconRotate,
    IconEdit,
    IconTrash,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";

const SUSPEND_PRESETS = [
    { label: "1 day", value: "1" },
    { label: "3 days", value: "3" },
    { label: "7 days", value: "7" },
    { label: "30 days", value: "30" },
];

/**
 * Row-level moderation actions for the students/teachers management tables —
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

    return (
        <>
            <Menu withArrow position="bottom-end" shadow="md">
                <Menu.Target>
                    <ActionIcon variant="light" color="gray">
                        <IconDotsVertical size={16} />
                    </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                    {onEdit && (
                        <Menu.Item
                            leftSection={<IconEdit size={14} />}
                            onClick={onEdit}
                        >
                            Edit
                        </Menu.Item>
                    )}
                    <Menu.Item
                        leftSection={<IconMessageCircle size={14} />}
                        onClick={() => router.push(`/chat?newId=${userId}`)}
                    >
                        Message
                    </Menu.Item>
                    {!isBanned && (
                        <Menu.Item
                            leftSection={<IconClockPause size={14} />}
                            onClick={() => setModal("suspend")}
                        >
                            {isCurrentlySuspended ? "Update suspension" : "Suspend"}
                        </Menu.Item>
                    )}
                    {!isBanned && (
                        <Menu.Item
                            color="red"
                            leftSection={<IconBan size={14} />}
                            onClick={() => setModal("ban")}
                        >
                            Ban
                        </Menu.Item>
                    )}
                    {(isBanned || isCurrentlySuspended) && (
                        <Menu.Item
                            color="teal"
                            leftSection={<IconRotate size={14} />}
                            onClick={handleReinstate}
                        >
                            Reinstate
                        </Menu.Item>
                    )}
                    <Menu.Divider />
                    <Menu.Item
                        color="red"
                        leftSection={<IconTrash size={14} />}
                        onClick={() => setModal("delete")}
                    >
                        Delete
                    </Menu.Item>
                </Menu.Dropdown>
            </Menu>

            <Modal
                opened={modal === "suspend"}
                onClose={closeModal}
                title={<Text fw={700}>Suspend {fullName} <Text span c="dimmed" fz="xs" ff="monospace">[{shortId(userId)}]</Text></Text>}
                centered
                radius="md"
            >
                <Stack gap="md">
                    <div>
                        <Text size="sm" fw={500} mb={6}>
                            Duration
                        </Text>
                        <SegmentedControl
                            fullWidth
                            value={days}
                            onChange={setDays}
                            data={SUSPEND_PRESETS}
                        />
                    </div>
                    <Textarea
                        label="Reason (optional)"
                        placeholder="Why is this account being suspended?"
                        value={reason}
                        onChange={(e) => setReason(e.currentTarget.value)}
                        minRows={3}
                    />
                    <Group justify="flex-end">
                        <Button variant="default" onClick={closeModal}>
                            Cancel
                        </Button>
                        <Button color="yellow" loading={loading} onClick={handleSuspend}>
                            Suspend
                        </Button>
                    </Group>
                </Stack>
            </Modal>

            <Modal
                opened={modal === "ban"}
                onClose={closeModal}
                title={<Text fw={700}>Ban {fullName} <Text span c="dimmed" fz="xs" ff="monospace">[{shortId(userId)}]</Text></Text>}
                centered
                radius="md"
            >
                <Stack gap="md">
                    <Text size="sm" c="dimmed">
                        This blocks all platform access immediately, until an admin reinstates the
                        account. This is separate from a teacher's course-level restrictions.
                    </Text>
                    <Textarea
                        label="Reason (optional)"
                        placeholder="Why is this account being banned?"
                        value={reason}
                        onChange={(e) => setReason(e.currentTarget.value)}
                        minRows={3}
                    />
                    <Group justify="flex-end">
                        <Button variant="default" onClick={closeModal}>
                            Cancel
                        </Button>
                        <Button color="red" loading={loading} onClick={handleBan}>
                            Ban Account
                        </Button>
                    </Group>
                </Stack>
            </Modal>
            <Modal
                opened={modal === "delete"}
                onClose={closeModal}
                title={<Text fw={700}>Delete {fullName} <Text span c="dimmed" fz="xs" ff="monospace">[{shortId(userId)}]</Text></Text>}
                centered
                radius="md"
            >
                <Stack gap="md">
                    <Text size="sm" c="dimmed">
                        This immediately deletes their login (Supabase account) and signs them out
                        everywhere — they cannot log back in, but their classes/recordings/chat/exam
                        history is kept. Their email becomes free for a brand-new signup. This cannot
                        be undone; there is no reinstate for a delete.
                    </Text>
                    <Textarea
                        label="Reason (optional)"
                        placeholder="Why is this account being deleted?"
                        value={reason}
                        onChange={(e) => setReason(e.currentTarget.value)}
                        minRows={3}
                    />
                    <div>
                        <Text size="sm" fw={500} mb={6}>
                            Type <Text span ff="monospace" fw={700}>{fullName}</Text> to confirm
                        </Text>
                        <Textarea
                            autosize
                            minRows={1}
                            value={confirmName}
                            onChange={(e) => setConfirmName(e.currentTarget.value)}
                            placeholder={fullName}
                        />
                    </div>
                    <Group justify="flex-end">
                        <Button variant="default" onClick={closeModal}>
                            Cancel
                        </Button>
                        <Button
                            color="red"
                            loading={loading}
                            disabled={confirmName !== fullName}
                            onClick={handleDelete}
                        >
                            Delete Account
                        </Button>
                    </Group>
                </Stack>
            </Modal>
        </>
    );
}
