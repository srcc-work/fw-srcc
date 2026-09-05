"use client";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { IconUsers, IconPlus, IconX, IconLink, IconUserExclamation } from "@tabler/icons-react";
import { Text, Group, Stack, Badge, Button, ActionIcon, Tooltip, SimpleGrid, Avatar } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { ModerationMenu } from "@/components/ModerationMenu";
import { LinkChildModal } from "./components/LinkChildModal";
import { StatCard } from "@/components/ui/StatCard";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface ParentRow {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    location: string | null;
    isBanned: boolean;
    suspendedUntil: string | null;
    children: { id: string; fullName: string; email: string; relationship: string | null }[];
    avatarUrl: string | null;
}

export default function ParentsPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/parents-directory", token] : null,
        swrFetcher,
    );
    const { data: studentsData } = useSWR(
        token ? ["/admin/students-directory", token] : null,
        swrFetcher,
    );

    const parents: ParentRow[] = data?.parents || [];
    const allStudents = studentsData?.students || [];

    const stats = useMemo(() => {
        const linkedChildren = parents.reduce((s, p) => s + p.children.length, 0);
        const unlinked = parents.filter((p) => p.children.length === 0).length;
        return { total: parents.length, linkedChildren, unlinked };
    }, [parents]);

    const [linkTarget, setLinkTarget] = useState<ParentRow | null>(null);

    const handleUnlink = async (parentId: string, studentId: string) => {
        try {
            const res = await apiFetch("/admin/parent-links", token, {
                method: "DELETE",
                body: JSON.stringify({ parentId, studentId }),
            });
            if (!res.success) throw new Error(res.error);
            notifications.show({ title: "Unlinked", message: "Student unlinked from parent.", color: "teal" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const columns: ManagementTableColumn<ParentRow>[] = [
        {
            key: "name",
            label: "Parent",
            render: (p) => (
                <Group gap={10} wrap="nowrap">
                    <Avatar src={p.avatarUrl} radius="xl" size="md" color="blue">
                        {p.fullName?.charAt(0).toUpperCase()}
                    </Avatar>
                    <Stack gap={0}>
                        <Group gap={6} wrap="nowrap">
                            <Text fw={600} size="sm" truncate>
                                {p.fullName}
                            </Text>
                            <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace", flexShrink: 0 }}>
                                ID {shortId(p.id)}
                            </Badge>
                        </Group>
                        <Text size="xs" c="dimmed">
                            {p.email}
                        </Text>
                    </Stack>
                </Group>
            ),
        },
        { key: "phone", label: "Phone", render: (p) => p.phone || "-" },
        {
            key: "children",
            label: "Linked Children",
            render: (p) => (
                <Group gap="xs" wrap="wrap" maw={280}>
                    {p.children.length === 0 ? (
                        <Text size="xs" c="dimmed">
                            None linked
                        </Text>
                    ) : (
                        p.children.map((c) => (
                            <Tooltip key={c.id} label={c.relationship ? `${c.fullName} - ${c.relationship}` : c.fullName}>
                                <Badge
                                    variant="light"
                                    color="ocean"
                                    rightSection={
                                        <ActionIcon
                                            size="xs"
                                            color="ocean"
                                            variant="light"
                                            onClick={() => handleUnlink(p.id, c.id)}
                                        >
                                            <IconX size={10} />
                                        </ActionIcon>
                                    }
                                >
                                    {c.fullName}
                                </Badge>
                            </Tooltip>
                        ))
                    )}
                    <Tooltip label="Link a child">
                        <ActionIcon
                            size="sm"
                            variant="light"
                            color="ocean"
                            onClick={() => setLinkTarget(p)}
                        >
                            <IconPlus size={14} />
                        </ActionIcon>
                    </Tooltip>
                </Group>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (p) => <AccountStatusBadge isBanned={p.isBanned} suspendedUntil={p.suspendedUntil} />,
        },
    ];

    return (
        <PageShell title="Parent Management" icon={<IconUsers size={20} />}>
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                {isLoading ? (
                    <Text c="dimmed" size="sm">
                        Loading parents...
                    </Text>
                ) : (
                    <Stack gap="md">
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                        <StatCard
                            label="Total Parents"
                            value={stats.total}
                            hint="Registered accounts"
                            icon={<IconUsers size={20} />}
                            delay={0.05}
                        />
                        <StatCard
                            label="Linked Children"
                            value={stats.linkedChildren}
                            hint="Across all parents"
                            icon={<IconLink size={20} />}
                            delay={0.1}
                        />
                        <StatCard
                            label="Unlinked"
                            value={stats.unlinked}
                            hint="No child linked yet"
                            icon={<IconUserExclamation size={20} />}
                            delay={0.15}
                        />
                    </SimpleGrid>
                    <ManagementTable
                        rows={parents}
                        columns={columns}
                        getId={(p) => p.id}
                        getSearchText={(p) => `${p.fullName} ${p.email} ${shortId(p.id)} ${p.children.map((c) => c.fullName).join(" ")}`}
                        searchPlaceholder="Search parents by name, email, or child..."
                        emptyMessage="No parents found."
                        renderActions={(p) => (
                            <Group justify="flex-end">
                                <ModerationMenu
                                    userId={p.id}
                                    fullName={p.fullName}
                                    isBanned={p.isBanned}
                                    suspendedUntil={p.suspendedUntil}
                                    token={token}
                                    onDone={() => mutate()}
                                />
                            </Group>
                        )}
                    />
                    </Stack>
                )}
            </div>

            {linkTarget && (
                <LinkChildModal
                    opened={!!linkTarget}
                    onClose={() => setLinkTarget(null)}
                    parentId={linkTarget.id}
                    parentName={linkTarget.fullName}
                    students={allStudents}
                    alreadyLinkedIds={linkTarget.children.map((c) => c.id)}
                    token={token}
                    onLinked={() => mutate()}
                />
            )}
        </PageShell>
    );
}
