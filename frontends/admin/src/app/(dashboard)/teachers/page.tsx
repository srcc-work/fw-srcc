"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { IconSchool, IconUserQuestion, IconClipboardList, IconMoodEmpty, IconSearch } from "@tabler/icons-react";
import { Tabs, SegmentedControl, Stack, Paper, Text, Loader, Box, Badge, Group, SimpleGrid, Avatar, TextInput, MultiSelect } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useMemo } from "react";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import useSWR from "swr";
import { TeacherApplication } from "./types";
import { ApplicationCard } from "./components/ApplicationCard";
import { TeacherDetailModal } from "./components/TeacherDetailModal";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { ModerationMenu } from "@/components/ModerationMenu";
import { StatCard } from "@/components/ui/StatCard";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

function ApplicationsTab() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [statusFilter, setStatusFilter] = useState("all");
    const [search, setSearch] = useState("");
    const [subjectFilter, setSubjectFilter] = useState<string[]>([]);
    const [classFilter, setClassFilter] = useState<string[]>([]);
    const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);

    // Notification deep-links land here as ?highlight=<applicationId>.
    const highlightSearchParams = useSearchParams();
    useEffect(() => {
        if (highlightSearchParams.get("highlight")) {
            setStatusFilter("all");
        }
    }, [highlightSearchParams]);
    useHighlightFromQuery("application");

    const { data, mutate, isLoading } = useSWR(
        token ? [`/admin/teacher-applications?status=${statusFilter}`, token] : null,
        swrFetcher,
    );

    const allApplications: TeacherApplication[] = data?.applications || [];

    const subjectOptions = useMemo(
        () => Array.from(new Set(allApplications.flatMap((a) => a.subjects || []))).sort(),
        [allApplications],
    );
    const classOptions = useMemo(
        () => Array.from(new Set(allApplications.flatMap((a) => a.gradeRange || []))).sort(),
        [allApplications],
    );

    const applications = useMemo(() => {
        const [rangeStart, rangeEnd] = dateRange;
        return allApplications.filter((a) => {
            if (search.trim()) {
                const q = search.toLowerCase();
                if (!`${a.fullName} ${a.email} ${a.contact} ${a.city || ""} ${a.subjects?.join(" ") || ""}`.toLowerCase().includes(q)) {
                    return false;
                }
            }
            if (subjectFilter.length > 0 && !a.subjects?.some((s) => subjectFilter.includes(s))) {
                return false;
            }
            if (classFilter.length > 0 && !a.gradeRange?.some((g) => classFilter.includes(g))) {
                return false;
            }
            if (rangeStart || rangeEnd) {
                const createdAt = new Date(a.createdAt);
                if (rangeStart && createdAt < rangeStart) return false;
                if (rangeEnd) {
                    const endOfDay = new Date(rangeEnd);
                    endOfDay.setHours(23, 59, 59, 999);
                    if (createdAt > endOfDay) return false;
                }
            }
            return true;
        });
    }, [allApplications, search, subjectFilter, classFilter, dateRange]);

    const hasActiveFilters = subjectFilter.length > 0 || classFilter.length > 0 || !!dateRange[0] || !!dateRange[1];

    if (isLoading) {
        return (
            <Box style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 300 }}>
                <Loader color="var(--primary)" />
            </Box>
        );
    }

    const newCount = allApplications.filter((a) => a.status === "NEW").length;

    return (
        <div>
            <Group justify="space-between" mb="lg" gap="md" wrap="wrap">
                <Group gap="md" wrap="wrap">
                    <SegmentedControl
                        value={statusFilter}
                        onChange={setStatusFilter}
                        data={[
                            { label: "All", value: "all" },
                            { label: "New", value: "NEW" },
                            { label: "Approved", value: "APPROVED" },
                            { label: "Rejected", value: "REJECTED" },
                        ]}
                        color="var(--primary)"
                        radius={radii.md}
                    />
                    <TextInput
                        placeholder="Search by name, email, phone, city, or subject..."
                        leftSection={<IconSearch size={16} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        w={320}
                    />
                    <MultiSelect
                        placeholder="Subject"
                        data={subjectOptions}
                        value={subjectFilter}
                        onChange={setSubjectFilter}
                        clearable
                        searchable
                        w={200}
                    />
                    <MultiSelect
                        placeholder="Class"
                        data={classOptions}
                        value={classFilter}
                        onChange={setClassFilter}
                        clearable
                        searchable
                        w={200}
                    />
                    <DatePickerInput
                        type="range"
                        placeholder="Applied date range"
                        value={dateRange}
                        onChange={(v) => setDateRange(v as [Date | null, Date | null])}
                        clearable
                        w={240}
                    />
                </Group>
                {newCount > 0 && (
                    <Badge color="var(--warning)" size="lg" radius="xl">
                        {newCount} new
                    </Badge>
                )}
            </Group>

            {applications.length === 0 ? (
                <Paper
                    withBorder
                    p="xl"
                    radius={radii.lg}
                    style={{ borderColor: "var(--border)", textAlign: "center", backgroundColor: "var(--surface-card)" }}
                >
                    <Text size="sm" style={{ color: "var(--text-muted)" }}>
                        {search.trim() || hasActiveFilters ? "No applications match your filters." : "No teacher applications found."}
                    </Text>
                </Paper>
            ) : (
                <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="lg">
                    {applications.map((app) => (
                        <div id={`application-${app.id}`} key={app.id} style={{ height: "100%" }}>
                            <ApplicationCard application={app} token={token} onMutate={mutate} />
                        </div>
                    ))}
                </SimpleGrid>
            )}
        </div>
    );
}

interface TeacherRow {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    location: string | null;
    existingBatches: { id: string }[];
    isBanned: boolean;
    suspendedUntil: string | null;
    avatarUrl: string | null;
}

function DirectoryTab() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/teachers-directory", token] : null,
        swrFetcher,
    );

    const teachers: TeacherRow[] = data?.teachers || [];
    const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
    const [detailEditMode, setDetailEditMode] = useState(false);

    const columns: ManagementTableColumn<TeacherRow>[] = [
        {
            key: "name",
            label: "Teacher",
            render: (t) => (
                <Group gap={10} wrap="nowrap">
                    <Avatar src={t.avatarUrl} radius="xl" size="md" color="blue">
                        {t.fullName?.charAt(0).toUpperCase()}
                    </Avatar>
                    <Stack gap={0}>
                        <Group gap={6}>
                            <Text fw={600} size="sm">
                                {t.fullName}
                            </Text>
                            <Badge variant="outline" size="xs" color="gray" style={{ fontFamily: "monospace" }}>
                                ID {shortId(t.id)}
                            </Badge>
                        </Group>
                        <Text size="xs" c="dimmed">
                            {t.email}
                        </Text>
                    </Stack>
                </Group>
            ),
        },
        { key: "phone", label: "Phone", render: (t) => t.phone || "-" },
        { key: "location", label: "Location", render: (t) => t.location || "-" },
        { key: "batches", label: "Active Batches", render: (t) => t.existingBatches?.length || 0 },
        {
            key: "status",
            label: "Status",
            render: (t) => (
                <AccountStatusBadge isBanned={t.isBanned} suspendedUntil={t.suspendedUntil} />
            ),
        },
    ];

    if (isLoading) {
        return (
            <Box style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 300 }}>
                <Loader color="var(--primary)" />
            </Box>
        );
    }

    return (
        <Stack gap="md">
            <ManagementTable
                rows={teachers}
                columns={columns}
                getId={(t) => t.id}
                getSearchText={(t) => `${t.fullName} ${t.email} ${t.location || ""} ${shortId(t.id)}`}
                searchPlaceholder="Search teachers by name, email, location, or ID..."
                emptyMessage="No teachers found."
                onRowClick={(t) => { setSelectedTeacherId(t.id); setDetailEditMode(false); }}
                renderActions={(t) => (
                    <Group justify="flex-end">
                        <ModerationMenu
                            userId={t.id}
                            fullName={t.fullName}
                            isBanned={t.isBanned}
                            suspendedUntil={t.suspendedUntil}
                            token={token}
                            onDone={() => mutate()}
                            onEdit={() => { setSelectedTeacherId(t.id); setDetailEditMode(true); }}
                        />
                    </Group>
                )}
            />

            <TeacherDetailModal
                opened={!!selectedTeacherId}
                onClose={() => setSelectedTeacherId(null)}
                token={token}
                teacherId={selectedTeacherId}
                startInEditMode={detailEditMode}
                onSaved={() => mutate()}
            />
        </Stack>
    );
}

export default function Page() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const { data: directoryData } = useSWR(token ? ["/admin/teachers-directory", token] : null, swrFetcher);
    const { data: applicationsData } = useSWR(token ? ["/admin/teacher-applications?status=all", token] : null, swrFetcher);

    const teachers: TeacherRow[] = directoryData?.teachers || [];
    const applications: TeacherApplication[] = applicationsData?.applications || [];

    const headerStats = useMemo(() => {
        const totalBatches = teachers.reduce((s, t) => s + (t.existingBatches?.length || 0), 0);
        const activeTeachers = teachers.filter((t) => (t.existingBatches?.length || 0) > 0).length;
        const pendingApplications = applications.filter((a) => a.status === "NEW").length;
        return {
            total: teachers.length,
            activeTeachers,
            pendingApplications,
            avgBatches: teachers.length > 0 ? Math.round((totalBatches / teachers.length) * 10) / 10 : 0,
        };
    }, [teachers, applications]);

    return (
        <PageShell title="Instructor Directory" icon={<IconSchool size={20} />}>
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                {(teachers.length > 0 || applications.length > 0) && (
                    <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md" mb="lg">
                        <StatCard label="Total Teachers" value={headerStats.total} hint="On platform" icon={<IconSchool size={20} />} delay={0.05} />
                        <StatCard label="Active Teachers" value={headerStats.activeTeachers} hint="With assigned batches" icon={<IconClipboardList size={20} />} delay={0.1} />
                        <StatCard label="Pending Applications" value={headerStats.pendingApplications} hint={headerStats.pendingApplications > 0 ? "Needs review" : "All caught up"} icon={<IconUserQuestion size={20} />} delay={0.15} />
                        <StatCard label="Avg Batches" value={headerStats.avgBatches} hint="Per teacher" icon={<IconMoodEmpty size={20} />} delay={0.2} />
                    </SimpleGrid>
                )}
                <Tabs defaultValue="applications" color="var(--primary)">
                    <Tabs.List mb="lg">
                        <Tabs.Tab value="directory" leftSection={<IconSchool size={16} />}>
                            Directory
                        </Tabs.Tab>
                        <Tabs.Tab value="applications" leftSection={<IconUserQuestion size={16} />}>
                            Applications
                        </Tabs.Tab>
                    </Tabs.List>

                    <Tabs.Panel value="directory">
                        <DirectoryTab />
                    </Tabs.Panel>

                    <Tabs.Panel value="applications">
                        <ApplicationsTab />
                    </Tabs.Panel>
                </Tabs>
            </div>
        </PageShell>
    );
}
