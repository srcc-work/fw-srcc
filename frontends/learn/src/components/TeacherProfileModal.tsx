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
    Button,
    Paper,
    Center,
    Loader,
    useMantineColorScheme,
} from "@mantine/core";
import { IconMessageCircle, IconSchool, IconCalendarTime, IconCircleCheck } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { colors, radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { ApiErrorState } from "@/components/ApiErrorState";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface TeacherDetailResponse {
    teacher: {
        id: string;
        fullName: string;
        location: string | null;
        preferredLanguage: string | null;
        qualification: string | null;
        yearsExperience: number | null;
        subjectsTaught: string[];
        bio: string | null;
        verified: boolean;
    };
    sharedBatches: {
        id: string;
        name: string;
        subject: string;
        grade: string;
        availability: Record<string, { enabled: boolean; slots?: { from: string; to: string }[]; from?: string; to?: string }>;
    }[];
}

function InfoField({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <Text size="xs" c="dimmed" tt="uppercase" fw={700} mb={2}>{label}</Text>
            <Text size="sm" fw={500}>{value}</Text>
        </div>
    );
}

function scheduleSummary(availability: TeacherDetailResponse["sharedBatches"][number]["availability"]): string {
    const activeDays = Object.entries(availability || {}).filter(([, v]) => v?.enabled);
    if (activeDays.length === 0) return "Flexible timing";
    return activeDays
        .map(([day, v]) => {
            const slots = v.slots || (v.from && v.to ? [{ from: v.from, to: v.to }] : []);
            const slotStr = slots.map((s) => `${s.from}–${s.to}`).join(", ");
            return `${day.substring(0, 3)} ${slotStr}`;
        })
        .join(" · ");
}

export function TeacherProfileModal({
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

    const { mutate,  error,  data, isLoading } = useSWR(
        opened && userId && token ? [`/student/teachers/${userId}`, token] : null,
        swrFetcher,
    );
    const detail: TeacherDetailResponse | null = data?.success ? data : null;

                                if (error) {
                                    return (
                                        <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                                            <ApiErrorState onRetry={() => mutate()} />
                                        </div>
                                    );
                                }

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
                    <Text c="dimmed" size="sm">{data.error || "Couldn't load this teacher's profile."}</Text>
                </Center>
            )}

            {!isLoading && detail && (
                <>
                    {/* Fixed header — identity block never scrolls out of view. */}
                    <div style={{ flexShrink: 0, padding: "24px 32px", borderBottom: `1px solid ${c.border}` }}>
                        <Group align="center" wrap="nowrap">
                            <Avatar size={72} radius={72} color="ocean">
                                {detail.teacher.fullName?.[0]?.toUpperCase()}
                            </Avatar>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <Group gap={8} align="center">
                                    <Text fw={800} size="xl" truncate>{detail.teacher.fullName}</Text>
                                    {detail.teacher.verified && (
                                        <IconCircleCheck size={20} color="var(--mantine-color-teal-6)" />
                                    )}
                                </Group>
                                <Group gap={6} mt={8}>
                                    <Badge variant="outline" color="gray" size="sm" style={{ fontFamily: "monospace" }}>ID {shortId(detail.teacher.id)}</Badge>
                                    {detail.teacher.subjectsTaught.map((s) => (
                                        <Badge key={s} variant="light" color="ocean" size="sm">{s}</Badge>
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
                                    <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Academic Profile</Text>
                                    <Stack gap="sm">
                                        <InfoField label="Qualification" value={detail.teacher.qualification || "-"} />
                                        <InfoField
                                            label="Experience"
                                            value={detail.teacher.yearsExperience !== null ? `${detail.teacher.yearsExperience} years` : "-"}
                                        />
                                        <InfoField label="Preferred Language" value={detail.teacher.preferredLanguage || "-"} />
                                        <InfoField label="Location" value={detail.teacher.location || "-"} />
                                    </Stack>
                                </Paper>

                                {detail.teacher.bio && (
                                    <Paper withBorder p="md" radius="lg" style={{ borderColor: c.border }}>
                                        <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb="sm">Bio</Text>
                                        <Text size="sm">{detail.teacher.bio}</Text>
                                    </Paper>
                                )}
                            </Stack>

                            <Paper withBorder p="lg" radius="lg" style={{ borderColor: c.border }}>
                                <Group gap={6} mb="md">
                                    <IconSchool size={14} className="text-[var(--text-muted)]" />
                                    <Text size="xs" fw={700} c="dimmed" tt="uppercase">Your Shared Batches</Text>
                                </Group>
                                <Stack gap="md">
                                    {detail.sharedBatches.map((b) => (
                                        <div key={b.id} className="rounded-lg p-3" style={{ backgroundColor: "var(--surface)" }}>
                                            <Group justify="space-between" wrap="nowrap">
                                                <div>
                                                    <Text size="sm" fw={600}>{b.subject} - {b.grade}</Text>
                                                    <Text size="xs" c="dimmed">{b.name}</Text>
                                                </div>
                                            </Group>
                                            <Group gap={6} mt={8}>
                                                <IconCalendarTime size={13} className="text-[var(--text-muted)]" />
                                                <Text size="xs" c="dimmed">{scheduleSummary(b.availability)}</Text>
                                            </Group>
                                        </div>
                                    ))}
                                    {detail.sharedBatches.length === 0 && (
                                        <Text size="sm" c="dimmed">No shared batches found.</Text>
                                    )}
                                </Stack>
                            </Paper>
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
