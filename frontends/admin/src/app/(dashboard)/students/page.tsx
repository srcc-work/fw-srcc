"use client";
import { PageShell } from "@/components/PageShell";
import { IconUsersGroup, IconMapPin, IconUserExclamation } from "@tabler/icons-react";
import { Text, Group, Stack, SimpleGrid, Badge, Avatar } from "@mantine/core";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard } from "@/components/ui/StatCard";
import { StudentDetailModal } from "./components/StudentDetailModal";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentRow {
    id: string;
    fullName: string;
    email: string;
    grade: string | null;
    city: string | null;
    parentName: string | null;
    parentPhone: string | null;
    batchCount: number;
    isBanned: boolean;
    suspendedUntil: string | null;
    avatarUrl: string | null;
}

export default function Page() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/students-directory", token] : null,
        swrFetcher,
    );

    const students: StudentRow[] = data?.students || [];
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
    const [detailEditMode, setDetailEditMode] = useState(false);

    const stats = useMemo(() => {
        const cities = new Set(students.filter((s) => s.city).map((s) => s.city));
        const unassigned = students.filter((s) => s.batchCount === 0).length;
        return { total: students.length, cities: cities.size, unassigned };
    }, [students]);

    const columns: ManagementTableColumn<StudentRow>[] = [
        {
            key: "name",
            label: "Student",
            render: (s) => (
                <Group gap={10} wrap="nowrap">
                    <Avatar src={s.avatarUrl} radius="xl" size="md" color="blue">
                        {s.fullName?.charAt(0).toUpperCase()}
                    </Avatar>
                    <Stack gap={0}>
                        <Group gap={6}>
                            <Text fw={600} size="sm">
                                {s.fullName}
                            </Text>
                            <Badge variant="outline" size="xs" color="gray" style={{ fontFamily: "monospace" }}>
                                ID {shortId(s.id)}
                            </Badge>
                        </Group>
                        <Text size="xs" c="dimmed">
                            {s.email}
                        </Text>
                    </Stack>
                </Group>
            ),
        },
        { key: "grade", label: "Grade", render: (s) => s.grade || "-" },
        { key: "city", label: "City", render: (s) => s.city || "-" },
        {
            key: "parent",
            label: "Parent Contact",
            render: (s) => (
                <Stack gap={0}>
                    <Text size="sm">{s.parentName || "-"}</Text>
                    {s.parentPhone && (
                        <Text size="xs" c="dimmed">
                            {s.parentPhone}
                        </Text>
                    )}
                </Stack>
            ),
        },
        { key: "batches", label: "Batches", render: (s) => s.batchCount },
        {
            key: "status",
            label: "Status",
            render: (s) => (
                <AccountStatusBadge isBanned={s.isBanned} suspendedUntil={s.suspendedUntil} />
            ),
        },
    ];

    return (
        <PageShell title="Student Management" icon={<IconUsersGroup size={20} />}>
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                {isLoading ? (
                    <Text c="dimmed" size="sm">
                        Loading students...
                    </Text>
                ) : (
                    <Stack gap="md">
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
                        <StatCard
                            label="Total Students"
                            value={stats.total}
                            hint="Enrolled on platform"
                            icon={<IconUsersGroup size={20} />}
                            delay={0.05}
                        />
                        <StatCard
                            label="Cities Reached"
                            value={stats.cities}
                            hint="Distinct student locations"
                            icon={<IconMapPin size={20} />}
                            delay={0.1}
                        />
                        <StatCard
                            label="Unassigned"
                            value={stats.unassigned}
                            hint="Not yet in a batch"
                            icon={<IconUserExclamation size={20} />}
                            delay={0.15}
                        />
                    </SimpleGrid>
                    <ManagementTable
                        rows={students}
                        columns={columns}
                        getId={(s) => s.id}
                        getSearchText={(s) => `${s.fullName} ${s.email} ${s.grade || ""} ${s.city || ""} ${shortId(s.id)}`}
                        searchPlaceholder="Search students by name, email, grade, or ID..."
                        emptyMessage="No students found."
                        onRowClick={(s) => { setSelectedStudentId(s.id); setDetailEditMode(false); }}
                        renderActions={(s) => (
                            <Group justify="flex-end">
                                <ModerationMenu
                                    userId={s.id}
                                    fullName={s.fullName}
                                    isBanned={s.isBanned}
                                    suspendedUntil={s.suspendedUntil}
                                    token={token}
                                    onDone={() => mutate()}
                                    onEdit={() => { setSelectedStudentId(s.id); setDetailEditMode(true); }}
                                />
                            </Group>
                        )}
                    />
                    </Stack>
                )}

                <StudentDetailModal
                    opened={!!selectedStudentId}
                    onClose={() => setSelectedStudentId(null)}
                    token={token}
                    studentId={selectedStudentId}
                    startInEditMode={detailEditMode}
                    onSaved={() => mutate()}
                />
            </div>
        </PageShell>
    );
}
