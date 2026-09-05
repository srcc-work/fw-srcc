"use client";
import {
    IconLayoutDashboard,
    IconUsersGroup,
    IconSchool,
    IconUsers,
    IconCalendarCheck,
    IconClipboardList,
    IconWallet,
    IconAlertTriangle,
} from "@tabler/icons-react";
import { Center, Loader, Text, SimpleGrid, Paper, Title, useMantineColorScheme, Badge, Group, Progress, Stack } from "@mantine/core";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { PageShell } from "@/components/PageShell";
import { StatCard } from "@/components/ui/StatCard";
import { TrendChart } from "@/components/charts/TrendChart";
import { CompareChart } from "@/components/charts/CompareChart";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";
import { LiveScheduleViewer } from "@/components/LiveScheduleViewer";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const SUBJECT_COLORS = ["ocean", "teal", "cyan", "indigo", "grape", "yellow"];

export default function AdminDashboardPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const { data, isLoading } = useSWR(
        session ? ["/admin/dashboard-stats", session.access_token] : null,
        swrFetcher,
    );

    const stats = data?.stats;

    return (
        <PageShell title="Dashboard" icon={<IconLayoutDashboard size={20} />}>
            <div className="relative overflow-hidden min-h-full">
                <GradientMesh variant="subtle" />
                <div className="relative z-10 p-6 max-w-[1400px] mx-auto w-full space-y-6">
                    <div>
                        <Title order={3} style={{ color: c.textPrimary }}>
                            Platform overview
                        </Title>
                        <Text size="sm" c="dimmed">
                            {new Date().toLocaleDateString("en-US", {
                                weekday: "long",
                                month: "long",
                                day: "numeric",
                            })}
                        </Text>
                    </div>

                    {isLoading || !stats ? (
                        <Center py={120}>
                            <Loader color="ocean" />
                        </Center>
                    ) : (
                        <>
                            <SimpleGrid cols={{ base: 1, sm: 2, lg: 5 }} spacing="md">
                                <StatCard
                                    label="Total Students"
                                    value={stats.totalStudents}
                                    hint="Total enrolled"
                                    icon={<IconUsersGroup size={20} />}
                                    delay={0.05}
                                />
                                <StatCard
                                    label="Total Teachers"
                                    value={stats.totalTeachers}
                                    hint="On platform"
                                    icon={<IconSchool size={20} />}
                                    delay={0.1}
                                />
                                <StatCard
                                    label="Active Batches"
                                    value={stats.activeBatches}
                                    hint="Approved & running"
                                    icon={<IconClipboardList size={20} />}
                                    delay={0.15}
                                />
                                <StatCard
                                    label="Pending Requests"
                                    value={stats.pendingRequests}
                                    hint={stats.pendingRequests > 0 ? "Needs attention" : "All caught up"}
                                    icon={<IconAlertTriangle size={20} />}
                                    delay={0.2}
                                />
                                <StatCard
                                    label="Revenue (MTD)"
                                    value={`₹${stats.totalRevenue.toLocaleString("en-IN")}`}
                                    hint={
                                        stats.pendingRevenue > 0
                                            ? `₹${stats.pendingRevenue.toLocaleString("en-IN")} pending`
                                            : "Last 6 months"
                                    }
                                    icon={<IconWallet size={20} />}
                                    delay={0.25}
                                />
                            </SimpleGrid>

                            <LiveScheduleViewer />

                            <Group gap="lg" c="dimmed" style={{ fontSize: 13 }}>
                                <Group gap={6}>
                                    <IconUsers size={14} />
                                    <Text size="xs" c="dimmed">{stats.totalParents} parent accounts linked</Text>
                                </Group>
                                <Group gap={6}>
                                    <IconCalendarCheck size={14} />
                                    <Text size="xs" c="dimmed">{stats.upcomingClasses} classes in the next 7 days</Text>
                                </Group>
                            </Group>

                            <SimpleGrid cols={{ base: 1, xl: 2 }} spacing="md">
                                <Paper
                                    p="lg"
                                    radius="md"
                                    style={{
                                        backgroundColor: c.surfaceCard,
                                        border: `1px solid ${c.border}`,
                                    }}
                                >
                                    <Group justify="space-between" mb="sm">
                                        <Title order={4}>
                                            Classes Held - Last 14 Days
                                        </Title>
                                        <Group gap={6}>
                                            <span style={{ width: 8, height: 8, borderRadius: 999, background: "var(--mantine-color-ocean-6)", display: "inline-block" }} />
                                            <Text size="xs" c="dimmed">Live Classes</Text>
                                        </Group>
                                    </Group>
                                    {data.classesTrend?.some((d: any) => d.Classes > 0) ? (
                                        <TrendChart
                                            data={data.classesTrend}
                                            dataKey="date"
                                            series={[{ name: "Classes", color: "ocean.6" }]}
                                            h={280}
                                        />
                                    ) : (
                                        <Center h={280}>
                                            <Text c="dimmed" size="sm">
                                                No classes scheduled in this window.
                                            </Text>
                                        </Center>
                                    )}
                                </Paper>

                                <Paper
                                    p="lg"
                                    radius="md"
                                    style={{
                                        backgroundColor: c.surfaceCard,
                                        border: `1px solid ${c.border}`,
                                    }}
                                >
                                    <Title order={4} mb="md">
                                        Active Batches by Subject
                                    </Title>
                                    {data.batchesBySubject?.length > 0 ? (
                                        <Stack gap="md" justify="center" h={280}>
                                            {data.batchesBySubject.map((d: any, i: number) => {
                                                const max = data.batchesBySubject[0].value;
                                                const color = SUBJECT_COLORS[i % SUBJECT_COLORS.length];
                                                return (
                                                    <div key={d.name}>
                                                        <Group justify="space-between" mb={4}>
                                                            <Text size="sm" fw={500}>{d.name}</Text>
                                                            <Text size="sm" fw={700} c={color}>{d.value}</Text>
                                                        </Group>
                                                        <Progress value={(d.value / max) * 100} color={color} size="md" radius="xl" />
                                                    </div>
                                                );
                                            })}
                                        </Stack>
                                    ) : (
                                        <Center h={280}>
                                            <Text c="dimmed" size="sm">
                                                No active batches yet.
                                            </Text>
                                        </Center>
                                    )}
                                </Paper>
                            </SimpleGrid>

                            <Paper
                                p="lg"
                                radius="md"
                                style={{
                                    backgroundColor: c.surfaceCard,
                                    border: `1px solid ${c.border}`,
                                }}
                            >
                                <Title order={4} mb={2}>
                                    Revenue Comparison - Last 6 Months
                                </Title>
                                <Text size="xs" c="dimmed" mb="sm">
                                    Monthly revenue vs. trailing average
                                </Text>
                                <CompareChart
                                    data={data.revenueTrend}
                                    dataKey="month"
                                    series={[{ name: "Revenue", color: "ocean.9" }]}
                                    h={260}
                                    valueFormatter={(v) => `₹${v.toLocaleString("en-IN")}`}
                                    referenceLines={
                                        data.revenueTrend?.length > 0
                                            ? [{
                                                  y:
                                                      data.revenueTrend.reduce((sum: number, d: any) => sum + (d.Revenue || 0), 0) /
                                                      data.revenueTrend.length,
                                                  label: "Trailing Avg",
                                                  color: "coral.5",
                                              }]
                                            : undefined
                                    }
                                />
                            </Paper>
                        </>
                    )}
                </div>
            </div>
        </PageShell>
    );
}
