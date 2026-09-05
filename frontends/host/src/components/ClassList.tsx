"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    IconPlus,
    IconCalendarEvent,
    IconVideo,
    IconLoader2,
    IconPlayerPlay,
    IconExternalLink,
    IconClock,
    IconTrash,
    IconShield,
    IconUsers,
    IconUser,
} from "@tabler/icons-react";
const Plus = (p: any) => <IconPlus {...p} />;
const CalendarDays = (p: any) => <IconCalendarEvent {...p} />;
const Video = (p: any) => <IconVideo {...p} />;
const Loader2 = (p: any) => <IconLoader2 {...p} />;
const MonitorPlay = (p: any) => <IconPlayerPlay {...p} />;
const ExternalLink = (p: any) => <IconExternalLink {...p} />;
const Clock = (p: any) => <IconClock {...p} />;
const Trash2 = (p: any) => <IconTrash {...p} />;
const Shield = (p: any) => <IconShield {...p} />;
const User = (p: any) => <IconUser {...p} />;
const Users = (p: any) => <IconUsers {...p} />;
import {
    Button,
    Card,
    Text,
    Group,
    Badge,
    Divider,
    Title,
    ThemeIcon,
    Stack,
    SimpleGrid,
    ActionIcon,
    Center,
    Container,
    Paper,
} from "@mantine/core";
import { colors } from "@/theme/tokens";
import { useTheme } from "next-themes";
import { RecordingThumb } from "@/components/ui/RecordingThumb";

const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

function formatDate(value?: string | Date) {
    if (!value) return "Flexible";
    return new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    }).format(new Date(value));
}

interface ClassListProps {
    classes: any[];
    activeTab?: "live" | "recordings";
    joiningClass: string | null;
    setShowCreateModal?: (v: boolean) => void;
    handleJoinClass: (id: string) => void;
    handleEndClass?: (id: string) => void;
    handleDeleteClass?: (id: string) => void;
}

export default function ClassList({
    classes,
    activeTab = "live",
    joiningClass,
    setShowCreateModal,
    handleJoinClass,
    handleEndClass,
    handleDeleteClass,
}: ClassListProps) {
    const router = useRouter();
    const { theme } = useTheme();
    const isDark = theme === "dark";
    const tColors = isDark ? colors.dark : colors;

    return (
        <Container fluid px={{ base: "md", lg: "xl" }} py="xl">
            {activeTab === "live" && (
                <Group justify="space-between" mb="xl">
                    <Title order={2}>Live Sessions</Title>
                    {setShowCreateModal && (
                        <Button
                            onClick={() => setShowCreateModal(true)}
                            leftSection={<Plus size={20} />}
                            size="md"
                        >
                            Plan Session
                        </Button>
                    )}
                </Group>
            )}

            {activeTab === "live" && (
                <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
                    {classes
                        .filter(
                            (c) =>
                                c.status === "ACTIVE" ||
                                c.status === "APPROVED" ||
                                c.status === "PENDING" ||
                                c.status === "COMPLETED",
                        )
                        .map((cls) => (
                            <div
                                key={cls.id}
                                className="flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 rounded-xl shadow-sm"
                            >
                                <Group justify="space-between" mb="md">
                                    <Badge
                                        color={
                                            cls.status === "ACTIVE"
                                                ? "green"
                                                : undefined
                                        }
                                        variant="light"
                                    >
                                        {cls.status}
                                    </Badge>
                                    <CalendarDays
                                        size={20}
                                        style={{
                                            color: "var(--mantine-color-dimmed)",
                                        }}
                                    />
                                </Group>
                                <Title order={3} mb="sm" lineClamp={2}>
                                    {cls.title}
                                </Title>
                                <Group gap="xs" mb="xl">
                                    <Clock
                                        size={14}
                                        style={{
                                            color: "var(--mantine-color-dimmed)",
                                        }}
                                    />
                                    <Text
                                        size="xs"
                                        fw={700}
                                        c="dimmed"
                                        tt="uppercase"
                                    >
                                        {formatDate(
                                            cls.scheduledFor ||
                                                cls.scheduled_for,
                                        )}
                                    </Text>
                                </Group>

                                <Group mt="auto" wrap="nowrap">
                                    <Button
                                        onClick={() => handleJoinClass(cls.id)}
                                        disabled={
                                            joiningClass === cls.id ||
                                            cls.status === "COMPLETED"
                                        }
                                        style={{ flex: 1 }}
                                        color={
                                            cls.status === "COMPLETED"
                                                ? "gray"
                                                : undefined
                                        }
                                        leftSection={
                                            joiningClass === cls.id ? (
                                                <Loader2
                                                    className="animate-spin"
                                                    size={20}
                                                />
                                            ) : (
                                                <Video size={20} />
                                            )
                                        }
                                    >
                                        {cls.status === "ACTIVE"
                                            ? "Re-Join Room"
                                            : cls.status === "COMPLETED"
                                              ? "Finished"
                                              : "Launch Session"}
                                    </Button>
                                    {cls.status !== "COMPLETED" &&
                                        handleEndClass && (
                                            <Button
                                                onClick={() =>
                                                    handleEndClass(cls.id)
                                                }
                                                color="red"
                                                variant="light"
                                                px="xs"
                                                title="Emergency End"
                                            >
                                                End
                                            </Button>
                                        )}
                                </Group>
                            </div>
                        ))}
                    {classes.length === 0 && (
                        <div style={{ gridColumn: "1 / -1" }}>
                            <Center
                                py={80}
                                className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-md bg-white dark:bg-slate-900"
                            >
                                <Stack align="center" gap="sm">
                                    <ThemeIcon
                                        size={64}
                                        variant="light"
                                        color="gray"
                                        radius="xl"
                                    >
                                        <Shield size={32} />
                                    </ThemeIcon>
                                    <Title order={3}>No sessions found</Title>
                                    <Text c="dimmed" ta="center" maw={400}>
                                        Get started by planning your first live
                                        class session with GlobalTutor.
                                    </Text>
                                </Stack>
                            </Center>
                        </div>
                    )}
                </SimpleGrid>
            )}

            {activeTab === "recordings" &&
                (() => {
                    const recordings = classes.filter(
                        (c) =>
                            c.status === "COMPLETED" ||
                            c.status === "ENDED" ||
                            c.recording_url ||
                            c.recordingUrl ||
                            c.hasWhiteboardEvents,
                    );

                    if (recordings.length === 0) {
                        return (
                            <div
                                style={{ backgroundColor: tColors.surfaceCard }}
                                className="border border-[var(--border-color)] rounded-md"
                            >
                                <Center py={80}>
                                    <Stack align="center" gap="sm">
                                        <ThemeIcon
                                            size={64}
                                            variant="light"
                                            color="gray"
                                            radius="xl"
                                        >
                                            <MonitorPlay size={32} />
                                        </ThemeIcon>
                                        <Title order={3}>
                                            No recordings found
                                        </Title>
                                        <Text c="dimmed" ta="center" maw={400}>
                                            Completed classes with recordings
                                            will appear here.
                                        </Text>
                                    </Stack>
                                </Center>
                            </div>
                        );
                    }

                    const grouped: Record<string, any[]> = {};
                    recordings.forEach((c) => {
                        const key = c.batchId || c.courseId || "standalone";
                        if (!grouped[key]) grouped[key] = [];
                        grouped[key].push(c);
                    });

                    return (
                        <Stack gap={40}>
                            {Object.entries(grouped).map(
                                ([batchId, batchClasses]) => {
                                    const batchName =
                                        batchId === "standalone"
                                            ? "Standalone Sessions"
                                            : batchClasses[0].title?.split(
                                                  " - Class",
                                              )[0] || "Batch Recordings";
                                    return (
                                        <div key={batchId}>
                                            <Divider
                                                my="md"
                                                label={
                                                    <Title order={4}>
                                                        {batchName}
                                                    </Title>
                                                }
                                                labelPosition="left"
                                            />
                                            <SimpleGrid
                                                cols={{ base: 1, sm: 2, lg: 3 }}
                                                spacing="lg"
                                            >
                                                {batchClasses.map((cls) => {
                                                    const accent = accentForSubject(
                                                        cls.subject || batchName,
                                                    );
                                                    return (
                                                    <div
                                                        key={cls.id}
                                                        onClick={() =>
                                                            router.push(
                                                                `/recordings/${cls.id}`,
                                                            )
                                                        }
                                                        className="flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:shadow-md transition-shadow cursor-pointer h-full group hover:border-sky-300 dark:hover:border-sky-800 rounded-xl overflow-hidden p-0"
                                                    >
                                                        <div className="relative aspect-video overflow-hidden border-b border-slate-200 dark:border-slate-800 rounded-t-xl flex items-center justify-center">
                                                            <RecordingThumb accent={accent} seed={cls.id} />
                                                            <ThemeIcon
                                                                size={48}
                                                                radius="xl"
                                                                color={accent}
                                                                variant="filled"
                                                                className="relative shadow-lg group-hover:scale-110 transition-transform z-10"
                                                            >
                                                                <MonitorPlay size={22} />
                                                            </ThemeIcon>

                                                            <Badge
                                                                size="xs"
                                                                variant="filled"
                                                                color="dark"
                                                                className="absolute bottom-3 right-3 opacity-90 z-10 backdrop-blur-sm bg-black/60 border border-white/10"
                                                            >
                                                                {cls.duration ||
                                                                    60}{" "}
                                                                MIN
                                                            </Badge>
                                                        </div>

                                                        <div className="flex flex-col flex-1 p-4">
                                                            <Text
                                                                fw={700}
                                                                lineClamp={2}
                                                                className="group-hover:text-[var(--mantine-primary-color-filled)] transition-colors"
                                                            >
                                                                {cls.title}
                                                            </Text>
                                                            <Text
                                                                size="sm"
                                                                c="dimmed"
                                                                mt={4}
                                                                lineClamp={1}
                                                            >
                                                                {cls.batchName ||
                                                                    "Recording"}
                                                            </Text>

                                                            {cls.agenda && (
                                                                <Text
                                                                    size="xs"
                                                                    c="dimmed"
                                                                    mt="xs"
                                                                    lineClamp={
                                                                        2
                                                                    }
                                                                    className="italic border-l-2 border-slate-200 dark:border-slate-700 pl-2"
                                                                >
                                                                    "
                                                                    {cls.agenda}
                                                                    "
                                                                </Text>
                                                            )}

                                                            <Stack
                                                                gap={8}
                                                                mt="md"
                                                            >
                                                                <Group gap="xs">
                                                                    <User
                                                                        size={
                                                                            14
                                                                        }
                                                                        style={{
                                                                            color: "var(--mantine-color-dimmed)",
                                                                        }}
                                                                    />
                                                                    <Text
                                                                        size="xs"
                                                                        c="dimmed"
                                                                    >
                                                                        {cls.teacherName ||
                                                                            "Instructor"}
                                                                    </Text>
                                                                </Group>
                                                                <Group gap="xs">
                                                                    <Users
                                                                        size={
                                                                            14
                                                                        }
                                                                        style={{
                                                                            color: "var(--mantine-color-dimmed)",
                                                                        }}
                                                                    />
                                                                    <Text
                                                                        size="xs"
                                                                        c="dimmed"
                                                                    >
                                                                        {
                                                                            cls.attendedCount
                                                                        }{" "}
                                                                        /{" "}
                                                                        {
                                                                            cls.totalEnrolled
                                                                        }{" "}
                                                                        Attended
                                                                    </Text>
                                                                </Group>
                                                            </Stack>

                                                            <Group
                                                                mt="auto"
                                                                pt="md"
                                                                justify="space-between"
                                                                className="border-t border-slate-100 dark:border-slate-800/50"
                                                            >
                                                                <Group gap="xs">
                                                                    <CalendarDays
                                                                        size={
                                                                            14
                                                                        }
                                                                        style={{
                                                                            color: "var(--mantine-color-dimmed)",
                                                                        }}
                                                                    />
                                                                    <Text
                                                                        size="xs"
                                                                        fw={700}
                                                                        c="dimmed"
                                                                        tt="uppercase"
                                                                    >
                                                                        {formatDate(
                                                                            cls.scheduledFor ||
                                                                                cls.scheduled_for ||
                                                                                cls.createdAt ||
                                                                                cls.created_at,
                                                                        )}
                                                                    </Text>
                                                                </Group>
                                                                {handleDeleteClass && (
                                                                    <ActionIcon
                                                                        variant="subtle"
                                                                        color="red"
                                                                        onClick={(
                                                                            e,
                                                                        ) => {
                                                                            e.preventDefault();
                                                                            e.stopPropagation();
                                                                            handleDeleteClass(
                                                                                cls.id,
                                                                            );
                                                                        }}
                                                                    >
                                                                        <Trash2
                                                                            size={
                                                                                16
                                                                            }
                                                                        />
                                                                    </ActionIcon>
                                                                )}
                                                            </Group>
                                                        </div>
                                                    </div>
                                                    );
                                                })}
                                            </SimpleGrid>
                                        </div>
                                    );
                                },
                            )}
                        </Stack>
                    );
                })()}
        </Container>
    );
}
