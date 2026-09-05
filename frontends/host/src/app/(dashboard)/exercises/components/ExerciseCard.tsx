import React from "react";
import { motion } from "motion/react";
import { Group, Text, Progress } from "@mantine/core";
import {
    IconFileText,
    IconTrash,
    IconBook,
    IconList,
    IconClock,
    IconShield,
    IconUsers,
} from "@tabler/icons-react";
import { colors, radii } from "@/theme/tokens";
import { useMantineColorScheme } from "@mantine/core";

interface ExerciseCardProps {
    exam: any;
    batchStudentCount?: number;
    onNavigate: (path: string) => void;
    onDelete: (id: string) => void;
}

export function ExerciseCard({
    exam,
    batchStudentCount,
    onNavigate,
    onDelete,
}: ExerciseCardProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;

    const isPublished = exam.status === "PUBLISHED";

    const now = Date.now();
    const startsAt = exam.startTime ? new Date(exam.startTime).getTime() : null;
    const endsAt = exam.endTime ? new Date(exam.endTime).getTime() : null;
    const scheduleState: "SCHEDULED" | "CLOSED" | null =
        startsAt && startsAt > now ? "SCHEDULED" : endsAt && endsAt < now ? "CLOSED" : null;

    const completionRate = batchStudentCount
        ? Math.min(100, Math.round(((exam.submissionCount || 0) / batchStudentCount) * 100))
        : null;
    const rateColor =
        completionRate === null || exam.submissionCount === 0
            ? colors.textMuted
            : completionRate >= 70
              ? colors.success
              : completionRate >= 35
                ? colors.warning
                : colors.danger;

    return (
        <motion.div
            whileHover={{ scale: 1.012 }}
            transition={{ duration: 0.15 }}
            onClick={() => onNavigate(`exercises/${exam.id}`)}
            style={{
                backgroundColor: tColors.surfaceCard,
                border: `1px solid ${tColors.border}`,
                borderRadius: 14,
                overflow: "hidden",
                cursor: "pointer",
                position: "relative",
                boxShadow: "0 1px 3px rgba(0,0,0,.04)",
            }}
        >
            <div
                style={{
                    height: 3,
                    background: isPublished ? colors.success : colors.warning,
                }}
            />
            <div style={{ padding: 24 }}>
                <Group justify="space-between" mb={16}>
                    <div
                        style={{
                            padding: 12,
                            borderRadius: radii.md,
                            background: isPublished
                                ? isDark
                                    ? "rgba(16, 185, 129, 0.15)"
                                    : "#ECFDF5"
                                : isDark
                                  ? "rgba(245, 158, 11, 0.15)"
                                  : "#FFFBEB",
                            color: isPublished
                                ? colors.success
                                : colors.warning,
                        }}
                    >
                        <IconFileText size={20} />
                    </div>
                    <Group gap={8}>
                        <span
                            style={{
                                padding: "4px 10px",
                                fontSize: 10,
                                fontWeight: 700,
                                borderRadius: radii.sm,
                                textTransform: "uppercase",
                                background: isPublished
                                    ? isDark
                                        ? "rgba(16, 185, 129, 0.15)"
                                        : "#ECFDF5"
                                    : isDark
                                      ? "rgba(245, 158, 11, 0.15)"
                                      : "#FFFBEB",
                                color: isPublished
                                    ? colors.success
                                    : colors.warning,
                            }}
                        >
                            {exam.status}
                        </span>
                        {scheduleState && (
                            <span
                                style={{
                                    padding: "4px 10px",
                                    fontSize: 10,
                                    fontWeight: 700,
                                    borderRadius: radii.sm,
                                    textTransform: "uppercase",
                                    background: scheduleState === "SCHEDULED"
                                        ? isDark ? "rgba(245, 158, 11, 0.15)" : "#FFFBEB"
                                        : isDark ? "rgba(148, 163, 184, 0.15)" : "#F1F5F9",
                                    color: scheduleState === "SCHEDULED" ? colors.warning : tColors.textMuted,
                                }}
                            >
                                {scheduleState === "SCHEDULED" ? "Scheduled" : "Closed"}
                            </span>
                        )}
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onDelete(exam.id);
                            }}
                            style={{
                                padding: 4,
                                borderRadius: radii.sm,
                                border: "none",
                                background: "transparent",
                                color: tColors.textMuted,
                                cursor: "pointer",
                            }}
                        >
                            <IconTrash size={15} />
                        </button>
                    </Group>
                </Group>
                <Text
                    fw={700}
                    size="lg"
                    mb={4}
                    style={{ color: tColors.textPrimary }}
                >
                    {exam.title}
                </Text>
                <Group gap={6} mb={16}>
                    <IconBook size={14} color={tColors.textMuted} />
                    <Text size="sm" style={{ color: tColors.textMuted }}>
                        {exam.courseTitle || "Unassigned"}
                    </Text>
                </Group>
                <Group
                    gap={16}
                    pt={12}
                    style={{ borderTop: `1px solid ${tColors.border}` }}
                >
                    <Group gap={4}>
                        <IconList size={14} color={tColors.textMuted} />
                        <Text size="xs" style={{ color: tColors.textMuted }}>
                            {exam.questionCount || 0} Qs
                        </Text>
                    </Group>
                    {exam.durationMinutes ? (
                        <Group gap={4}>
                            <IconClock size={14} color={tColors.textMuted} />
                            <Text
                                size="xs"
                                style={{ color: tColors.textMuted }}
                            >
                                {exam.durationMinutes} mins
                            </Text>
                        </Group>
                    ) : (
                        <Group gap={4}>
                            <IconShield size={14} color={tColors.textMuted} />
                            <Text
                                size="xs"
                                style={{ color: tColors.textMuted }}
                            >
                                Untimed
                            </Text>
                        </Group>
                    )}
                    <Group gap={4} ml="auto">
                        <IconUsers size={14} color={tColors.textMuted} />
                        <Text size="xs" style={{ color: tColors.textMuted }}>
                            {exam.submissionCount} submission{exam.submissionCount === 1 ? "" : "s"}
                            {exam.submissionCount > 0 && typeof exam.averageScore === "number" && exam.maxScore > 0
                                ? ` · avg ${Math.round((exam.averageScore / exam.maxScore) * 100)}%`
                                : ""}
                        </Text>
                    </Group>
                </Group>

                <div style={{ marginTop: 14 }}>
                    <Group justify="space-between" mb={4}>
                        <Text size="xs" fw={600} style={{ color: tColors.textMuted }}>
                            Completion rate
                        </Text>
                        <Text size="xs" fw={700} style={{ color: rateColor }}>
                            {exam.submissionCount === 0
                                ? "Not started"
                                : completionRate === null
                                  ? `${exam.submissionCount} submitted`
                                  : `${completionRate}%`}
                        </Text>
                    </Group>
                    <Progress
                        value={completionRate ?? (exam.submissionCount > 0 ? 100 : 0)}
                        color={
                            exam.submissionCount === 0
                                ? "gray"
                                : (completionRate ?? 100) >= 70
                                  ? "teal"
                                  : (completionRate ?? 100) >= 35
                                    ? "yellow"
                                    : "red"
                        }
                        size="sm"
                        radius="xl"
                    />
                </div>
            </div>
        </motion.div>
    );
}
