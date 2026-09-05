"use client";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import {
    Modal,
    Stack,
    Group,
    Text,
    Avatar,
    Badge,
    Loader,
    Center,
    Button,
    SimpleGrid,
    RingProgress,
    Paper,
    useMantineColorScheme,
} from "@mantine/core";
import { BarChart } from "@mantine/charts";
import { IconMessageCircle, IconClockHour4, IconCalendarCheck, IconSchool, IconTrophy } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { colors, radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentDetailResponse {
    student: {
        id: string;
        fullName: string;
        location: string | null;
        grade: string | null;
        city: string | null;
        parentName: string | null;
    };
    sharedBatches: { id: string; name: string; subject: string; grade: string }[];
    attendance: {
        totalClasses: number;
        attended: number;
        attendanceRate: number;
        lastAttended: { classId: string; subject: string; batchName: string; date: string; durationMinutes: number; percentage: number; status: string } | null;
        recentClasses: { classId: string; subject: string; date: string; durationMinutes: number; percentage: number; status: string }[];
    };
    performance: {
        examsTaken: number;
        averageScorePercent: number | null;
        recentSubmissions: { examTitle: string; score: number | null; maxScore: number | null; submittedAt: number | null; status: string }[];
    };
}

const STATUS_COLORS: Record<string, string> = { PRESENT: "teal", PARTIAL: "yellow", ABSENT: "red" };

function InfoField({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <Text size="xs" c="dimmed" tt="uppercase" fw={700} mb={2}>{label}</Text>
            <Text size="sm" fw={500}>{value}</Text>
        </div>
    );
}

export function StudentProfileModal({
    userId,
    opened,
    onClose,
    token,
}: {
    userId: string;
    opened: boolean;
    onClose: () => void;
    token: string;
}) {
    const router = useRouter();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const { data, isLoading } = useSWR(
        opened && userId && token ? [`/teacher/students/${userId}`, token] : null,
        swrFetcher,
    );
    const detail: StudentDetailResponse | null = data?.success ? data : null;

    const chartData = detail
        ? detail.attendance.recentClasses
              .slice()
              .reverse()
              .map((c) => ({
                  date: new Date(c.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
                  attendance: c.percentage,
              }))
        : [];

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            withCloseButton={false}
            size="100%"
            radius={radii.xl}
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    height: "88vh",
                    backgroundColor: c.surfaceCard,
                    borderColor: c.border,
                    borderWidth: 1,
                    borderStyle: "solid",
                },
                body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", height: "100%" },
            }}
        >
            {(isLoading || !data) && (
                <Center style={{ flex: 1 }}>
                    <Loader color="ocean" />
                </Center>
            )}

            {!isLoading && data && !data.success && (
                <Center style={{ flex: 1 }}>
                    <Text c="dimmed" size="sm">{data.error || "Couldn't load this student's profile."}</Text>
                </Center>
            )}

            {!isLoading && detail && (
                <>
                    {/* Fixed header — identity block never scrolls out of view. */}
                    <div style={{ flexShrink: 0, padding: "24px 32px", borderBottom: `1px solid ${c.border}` }}>
                        <Group align="center" wrap="nowrap">
                            <Avatar size={72} radius={72} color="ocean">
                                {detail.student.fullName?.[0]?.toUpperCase()}
                            </Avatar>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <Text fw={800} size="xl" truncate>{detail.student.fullName}</Text>
                                <Group gap={6} mt={8}>
                                    <Badge variant="outline" color="gray" size="sm" style={{ fontFamily: "monospace" }}>ID {shortId(detail.student.id)}</Badge>
                                    {detail.student.grade && <Badge variant="light" color="cyan" size="sm">{detail.student.grade}</Badge>}
                                    {detail.sharedBatches.map((b) => (
                                        <Badge key={b.id} variant="light" color="ocean" size="sm">{b.subject}</Badge>
                                    ))}
                                </Group>
                            </div>
                            <Button variant="subtle" color="gray" onClick={onClose}>
                                Close
                            </Button>
                        </Group>
                    </div>

                    {/* Scrollable body — everything else. */}
                    <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px" }}>
                        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
                            <Stack gap="lg">
                                <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                    <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Profile</Text>
                                    <Stack gap="sm">
                                        <InfoField label="City" value={detail.student.city || detail.student.location || "-"} />
                                        <InfoField label="Parent" value={detail.student.parentName || "-"} />
                                    </Stack>
                                </Paper>

                                <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                    <Group gap={6} mb="sm">
                                        <IconSchool size={14} className="text-[var(--text-muted)]" />
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase">Shared Batches</Text>
                                    </Group>
                                    <Stack gap={8}>
                                        {detail.sharedBatches.map((b) => (
                                            <div key={b.id}>
                                                <Text size="sm" fw={600}>{b.subject} - {b.grade}</Text>
                                                <Text size="xs" c="dimmed">{b.name}</Text>
                                            </div>
                                        ))}
                                        {detail.sharedBatches.length === 0 && (
                                            <Text size="sm" c="dimmed">No shared batches found.</Text>
                                        )}
                                    </Stack>
                                </Paper>
                            </Stack>

                            <Stack gap="lg">
                                <Paper withBorder p="lg" radius="lg" style={{ borderColor: c.border }}>
                                    <Group gap={6} mb="md">
                                        <IconCalendarCheck size={14} className="text-[var(--text-muted)]" />
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase">Attendance</Text>
                                    </Group>
                                    <Group align="center" gap="xl" wrap="nowrap">
                                        <RingProgress
                                            size={110}
                                            thickness={11}
                                            roundCaps
                                            sections={[{ value: detail.attendance.attendanceRate, color: detail.attendance.attendanceRate >= 80 ? "teal" : detail.attendance.attendanceRate >= 50 ? "yellow" : "red" }]}
                                            label={
                                                <Text ta="center" fw={800} size="lg">
                                                    {detail.attendance.attendanceRate}%
                                                </Text>
                                            }
                                        />
                                        <Stack gap={6} style={{ flex: 1 }}>
                                            <Text size="sm">
                                                Attended <strong>{detail.attendance.attended}</strong> of{" "}
                                                <strong>{detail.attendance.totalClasses}</strong> classes held
                                            </Text>
                                            {detail.attendance.lastAttended ? (
                                                <Group gap={6}>
                                                    <IconClockHour4 size={14} className="text-[var(--text-muted)]" />
                                                    <Text size="sm" c="dimmed">
                                                        Last attended <strong>{detail.attendance.lastAttended.subject}</strong> on{" "}
                                                        {new Date(detail.attendance.lastAttended.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                                                        {" "}for {detail.attendance.lastAttended.durationMinutes} min
                                                    </Text>
                                                </Group>
                                            ) : (
                                                <Text size="sm" c="dimmed">No completed classes attended yet.</Text>
                                            )}
                                        </Stack>
                                    </Group>

                                    {chartData.length > 0 && (
                                        <BarChart
                                            mt="lg"
                                            h={160}
                                            data={chartData}
                                            dataKey="date"
                                            series={[{ name: "attendance", color: "ocean.6" }]}
                                            barProps={{ radius: 4 }}
                                            yAxisProps={{ domain: [0, 100] }}
                                            tooltipAnimationDuration={200}
                                        />
                                    )}

                                    {detail.attendance.recentClasses.length > 0 && (
                                        <Stack gap={6} mt="md">
                                            {detail.attendance.recentClasses.slice(0, 5).map((cls) => (
                                                <Group key={cls.classId} justify="space-between">
                                                    <Text size="xs" c="dimmed">
                                                        {cls.subject} - {new Date(cls.date).toLocaleDateString()}
                                                    </Text>
                                                    <Badge size="xs" variant="light" color={STATUS_COLORS[cls.status]}>
                                                        {cls.status} · {cls.percentage}%
                                                    </Badge>
                                                </Group>
                                            ))}
                                        </Stack>
                                    )}
                                </Paper>

                                <Paper withBorder p="lg" radius="lg" style={{ borderColor: c.border }}>
                                    <Group gap={6} mb="md">
                                        <IconTrophy size={14} className="text-[var(--text-muted)]" />
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase">Exam Performance</Text>
                                    </Group>
                                    <SimpleGrid cols={2} spacing="md" mb="md">
                                        <div>
                                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Exams Taken</Text>
                                            <Text size="lg" fw={700}>{detail.performance.examsTaken}</Text>
                                        </div>
                                        <div>
                                            <Text size="xs" c="dimmed" tt="uppercase" fw={700}>Average Score</Text>
                                            <Text size="lg" fw={700}>
                                                {detail.performance.averageScorePercent !== null ? `${detail.performance.averageScorePercent}%` : "-"}
                                            </Text>
                                        </div>
                                    </SimpleGrid>
                                    {detail.performance.recentSubmissions.length > 0 && (
                                        <Stack gap={6}>
                                            {detail.performance.recentSubmissions.map((sub, i) => (
                                                <Group key={i} justify="space-between">
                                                    <Text size="xs" c="dimmed">{sub.examTitle}</Text>
                                                    <Text size="xs" fw={600}>
                                                        {sub.score !== null ? `${sub.score}/${sub.maxScore}` : sub.status}
                                                    </Text>
                                                </Group>
                                            ))}
                                        </Stack>
                                    )}
                                </Paper>
                            </Stack>
                        </div>
                    </div>

                    {/* Fixed footer — primary action, always visible, never squeezed by
                        the identity block since it has its own row now. */}
                    <div style={{ flexShrink: 0, padding: "16px 32px", borderTop: `1px solid ${c.border}` }}>
                        <Button
                            size="md"
                            color="ocean"
                            leftSection={<IconMessageCircle size={18} />}
                            onClick={() => { onClose(); router.push(`/chat?newId=${userId}`); }}
                        >
                            Message
                        </Button>
                    </div>
                </>
            )}
        </Modal>
    );
}
