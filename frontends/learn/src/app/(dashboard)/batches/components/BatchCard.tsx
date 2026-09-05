"use client";

import { useRouter } from "next/navigation";
import {
    Button,
    Text,
    Group,
    Badge,
    Avatar,
    HoverCard,
    ActionIcon,
    Tooltip,
} from "@mantine/core";
import { IconMessageCircle, IconCalendarTime, IconUsers, IconRefresh } from "@tabler/icons-react";

// Deterministic (not Math.random — SSR-unsafe) subject accent color, so the
// same subject always gets the same color across renders/reloads. Mirrors
// host's BatchCard for cross-app visual consistency.
const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) {
        hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    }
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

function scheduleSummary(availability: any): string {
    const activeDays = Object.entries(availability || {}).filter(([, v]: any) => v?.enabled);
    if (activeDays.length === 0) return "Flexible timing";
    const dayNames = activeDays.map(([day]) => day.substring(0, 3)).join(", ");
    const [, first] = activeDays[0] as [string, any];
    const slot = first.slots?.[0] || first;
    return `${dayNames} · ${slot.from}–${slot.to}`;
}

export function BatchCard({
    batch,
    payment,
    payingId,
    startingDm,
    onPay,
    onMessageTeacher,
    onSelectTeacher,
}: {
    batch: any;
    payment: any;
    payingId: string | null;
    startingDm: string | null;
    onPay: (paymentId: string) => void;
    onMessageTeacher: (teacherId: string) => void;
    onSelectTeacher: (teacher: any) => void;
}) {
    const router = useRouter();
    const isPaid = payment?.status === "paid";
    const locked = payment && !isPaid;
    const accent = accentForSubject(batch.subject || "");
    const students = batch.students || [];
    // Renewal only makes sense for a finished, paid (non-demo) batch — a
    // free demo has no "renew" concept, and an ongoing batch isn't done yet.
    const isDemo = batch.isDemo ?? !batch.bundleId;
    const canRenew = !isDemo && batch.isCompleted && batch.renewalStatus === "none";
    const renewalPending = !isDemo && batch.isCompleted && batch.renewalStatus === "requested";
    const renewalApproved = !isDemo && batch.isCompleted && batch.renewalStatus === "approved";

    return (
        <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] hover:shadow-md transition-shadow p-5 rounded-xl shadow-sm h-full">
            <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                    <Group gap={6} mb={4}>
                        <Badge variant="light" size="sm" color="cyan" radius="xl">
                            {batch.grade}
                        </Badge>
                        <Badge variant="light" size="sm" color={accent} radius="xl">
                            {batch.subject}
                        </Badge>
                        {(batch.isDemo ?? !batch.bundleId) && (
                            <Badge variant="filled" size="sm" color="grape" radius="xl">
                                Demo
                            </Badge>
                        )}
                        {batch.isCompleted && (
                            <Badge variant="light" size="sm" color="gray" radius="xl">
                                Completed
                            </Badge>
                        )}
                        {renewalPending && (
                            <Badge variant="light" size="sm" color="yellow" radius="xl">
                                Renewal pending
                            </Badge>
                        )}
                        {renewalApproved && (
                            <Badge variant="light" size="sm" color="teal" radius="xl">
                                Renewed
                            </Badge>
                        )}
                    </Group>
                    <Text fw={700} size="sm" lineClamp={1} className="text-[var(--text-primary)]">
                        {batch.name}
                    </Text>
                    {batch.description && (
                        <Text size="xs" c="dimmed" lineClamp={2} mt={2}>
                            {batch.description}
                        </Text>
                    )}
                </div>
                {payment && (
                    <Badge variant="dot" size="sm" color={isPaid ? "teal" : "yellow"}>
                        {isPaid ? "Paid" : "Pending"}
                    </Badge>
                )}
            </div>

            {locked && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-2 mb-3 px-3 py-2 rounded-lg bg-yellow-50 dark:bg-yellow-900/20">
                    <Text size="xs" fw={500} className="text-[var(--text-primary)]">
                        ₹{payment.amount} due to join classes
                    </Text>
                    <Button
                        size="xs"
                        color="teal"
                        loading={payingId === payment.id}
                        onClick={() => onPay(payment.id)}
                        className="w-full sm:w-auto"
                    >
                        Pay Now
                    </Button>
                </div>
            )}

            <div
                className="flex flex-col gap-2"
                style={locked ? { opacity: 0.5, pointerEvents: "none" } : undefined}
            >
                <Group
                    justify="space-between"
                    wrap="nowrap"
                    className="cursor-pointer -mx-1 px-1 py-1 rounded-lg transition-colors hover:bg-[var(--surface)]"
                    onClick={() => onSelectTeacher(batch.teacher)}
                >
                    <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
                        <Avatar size="sm" radius="xl" color={accent}>
                            {(batch.teacher?.name || batch.teacher?.email || "?").charAt(0).toUpperCase()}
                        </Avatar>
                        <Text size="xs" fw={600} lineClamp={1} className="text-[var(--text-primary)]">
                            {batch.teacher.name}
                        </Text>
                    </Group>
                    <Tooltip label="Message teacher">
                        <ActionIcon
                            variant="light"
                            color={accent}
                            radius="xl"
                            loading={startingDm === batch.teacher.id}
                            onClick={(e) => {
                                e.stopPropagation();
                                onMessageTeacher(batch.teacher.id);
                            }}
                        >
                            <IconMessageCircle size={14} />
                        </ActionIcon>
                    </Tooltip>
                </Group>

                <Group gap={6} wrap="nowrap">
                    <IconCalendarTime size={13} className="text-[var(--text-muted)] shrink-0" />
                    <Text size="xs" c="dimmed" lineClamp={1} style={{ flex: 1 }}>
                        {scheduleSummary(batch.availability)}
                    </Text>
                    <Button
                        size="compact-xs"
                        variant="subtle"
                        onClick={() => router.push(`/schedule?batchId=${batch.id}`)}
                    >
                        View
                    </Button>
                </Group>

                <div className="flex flex-col sm:flex-row justify-between sm:items-center mt-3 pt-3 gap-2" style={{ borderTop: "1px solid var(--border)" }}>
                    <Group gap={4}>
                        <IconUsers size={13} className="text-[var(--text-muted)]" />
                        <Text size="xs" c="dimmed">{batch.studentCount || 0} enrolled</Text>
                        {students.length > 0 && (
                            <Group gap={0} ml={4}>
                                {students.slice(0, 3).map((s: any) => (
                                    <HoverCard key={s.id} width={180} shadow="md" withArrow openDelay={200} closeDelay={100}>
                                        <HoverCard.Target>
                                            <Avatar
                                                size={20}
                                                radius="xl"
                                                color="ocean"
                                                className="cursor-default border-2 border-[var(--surface-card)] -mr-1.5"
                                            >
                                                {(s.name || s.email || "?")[0].toUpperCase()}
                                            </Avatar>
                                        </HoverCard.Target>
                                        <HoverCard.Dropdown>
                                            <Text size="xs" fw={500}>{s.name || "Unknown Student"}</Text>
                                            <Text size="xs" c="dimmed">{s.email}</Text>
                                        </HoverCard.Dropdown>
                                    </HoverCard>
                                ))}
                            </Group>
                        )}
                    </Group>
                    {batch.monthlyPrice && (
                        <Text size="xs" fw={700} c={accent}>
                            ₹{batch.monthlyPrice}/mo
                        </Text>
                    )}
                </div>

                {canRenew && (
                    <Button
                        size="xs"
                        variant="light"
                        color="teal"
                        fullWidth
                        mt={4}
                        leftSection={<IconRefresh size={14} />}
                        onClick={() => router.push(`/renew/${batch.id}`)}
                    >
                        Renew this batch
                    </Button>
                )}
            </div>
        </div>
    );
}
