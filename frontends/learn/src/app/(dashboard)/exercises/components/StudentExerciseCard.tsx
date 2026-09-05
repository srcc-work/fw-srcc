import React from "react";
import { Button, Text, Group } from "@mantine/core";
import {
    IconClipboardList,
    IconChevronRight,
    IconTrophy,
    IconCircleCheck,
    IconClock,
    IconBook,
    IconList,
    IconShield,
} from "@tabler/icons-react";
import { ExamItem } from "@/modules/student/StudentContext";
import { colors, radii } from "@/theme/tokens";
import { useMantineColorScheme } from "@mantine/core";

interface StudentExerciseCardProps {
    exam: ExamItem;
    onTakeExam: (id: string) => void;
    onViewResult: (id: string) => void;
}

export function StudentExerciseCard({
    exam,
    onTakeExam,
    onViewResult,
}: StudentExerciseCardProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;

    const isCompleted = exam.status === "COMPLETED";
    const isMissed = exam.status === "MISSED";
    const isScheduled = exam.status === "SCHEDULED";

    return (
        <div
            className="group"
            style={{
                backgroundColor: tColors.surfaceCard,
                border: `1px solid ${tColors.border}`,
                borderRadius: 24,
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                height: "100%",
                position: "relative",
                boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
                transition: "all 0.2s ease",
            }}
        >
            <div
                style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    height: 6,
                    backgroundColor: isCompleted
                        ? colors.success
                        : colors.primary,
                }}
            />

            <div
                style={{
                    padding: "24px 32px",
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                }}
            >
                <Group justify="space-between" align="flex-start" mb={24}>
                    <div
                        style={{
                            padding: 14,
                            borderRadius: 16,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            border: `1px solid ${isCompleted ? (isDark ? "rgba(16,185,129,0.2)" : "#D1FAE5") : isDark ? "rgba(14,165,233,0.2)" : "#BAE6FD"}`,
                            backgroundColor: isCompleted
                                ? isDark
                                    ? "rgba(16,185,129,0.1)"
                                    : "#ECFDF5"
                                : isDark
                                  ? "rgba(14,165,233,0.1)"
                                  : "#F0F9FF",
                            color: isCompleted
                                ? colors.success
                                : colors.primary,
                            transition: "transform 0.2s",
                        }}
                    >
                        {isCompleted ? (
                            <IconTrophy size={22} />
                        ) : (
                            <IconClipboardList size={22} />
                        )}
                    </div>
                    {isCompleted ? (
                        <span
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "4px 12px",
                                fontSize: 12,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: colors.success,
                                backgroundColor: isDark
                                    ? "rgba(16,185,129,0.1)"
                                    : "#D1FAE5",
                                borderRadius: 9999,
                            }}
                        >
                            <IconCircleCheck size={14} /> Completed
                        </span>
                    ) : isMissed ? (
                        <span
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "4px 12px",
                                fontSize: 12,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: colors.danger,
                                backgroundColor: isDark
                                    ? "rgba(225,29,72,0.1)"
                                    : "#FFE4E6",
                                borderRadius: 9999,
                            }}
                        >
                            <IconClock size={14} /> Missed
                        </span>
                    ) : isScheduled ? (
                        <span
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "4px 12px",
                                fontSize: 12,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: "#B45309",
                                backgroundColor: isDark
                                    ? "rgba(217,119,6,0.12)"
                                    : "#FEF3C7",
                                borderRadius: 9999,
                            }}
                        >
                            <IconClock size={14} /> Scheduled
                        </span>
                    ) : (
                        <span
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "4px 12px",
                                fontSize: 12,
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.05em",
                                color: colors.primary,
                                backgroundColor: isDark
                                    ? "rgba(14,165,233,0.1)"
                                    : "#E0F2FE",
                                borderRadius: 9999,
                            }}
                        >
                            <IconClock size={14} /> Not Started
                        </span>
                    )}
                </Group>

                <div style={{ flex: 1 }}>
                    <Text
                        fw={800}
                        size="xl"
                        mb={12}
                        style={{ color: tColors.textPrimary, lineHeight: 1.2 }}
                    >
                        {exam.title}
                    </Text>
                    <Group gap={8} mb={16}>
                        <IconBook size={16} color={tColors.textMuted} />
                        <Text
                            size="sm"
                            fw={500}
                            style={{ color: tColors.textMuted }}
                        >
                            {exam.subject
                                ? `${exam.subject} · ${exam.courseTitle || exam.classTitle || "General Practice"}`
                                : exam.courseTitle ||
                                  exam.classTitle ||
                                  "General Practice"}
                            {exam.endTime &&
                                ` · Due ${new Date(exam.endTime).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                        </Text>
                    </Group>
                </div>

                <Group
                    gap={12}
                    mt={16}
                    pt={16}
                    style={{
                        borderTop: `1px solid ${tColors.border}`,
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                    }}
                >
                    <Group gap={8}>
                        <IconList size={16} color={tColors.textMuted} />
                        <Text
                            size="sm"
                            fw={500}
                            style={{ color: tColors.textMuted }}
                        >
                            {exam.questionCount || 0} Qs
                        </Text>
                    </Group>
                    {exam.durationMinutes ? (
                        <Group gap={8}>
                            <IconClock size={16} color={tColors.textMuted} />
                            <Text
                                size="sm"
                                fw={500}
                                style={{ color: tColors.textMuted }}
                            >
                                {exam.durationMinutes} mins
                            </Text>
                        </Group>
                    ) : (
                        <Group gap={8}>
                            <IconShield size={16} color={tColors.textMuted} />
                            <Text
                                size="sm"
                                fw={500}
                                style={{ color: tColors.textMuted }}
                            >
                                Untimed
                            </Text>
                        </Group>
                    )}
                </Group>
            </div>

            <div
                style={{
                    padding: 24,
                    backgroundColor: tColors.surface,
                    borderTop: `1px solid ${tColors.border}`,
                }}
            >
                {isCompleted ? (
                    <Button
                        variant="outline"
                        fullWidth
                        h={48}
                        radius={radii.xl}
                        color="gray"
                        onClick={() => onViewResult(exam.id)}
                        styles={{
                            root: {
                                borderColor: tColors.border,
                                backgroundColor: tColors.surfaceCard,
                                color: tColors.textPrimary,
                                padding: 0,
                            },
                            inner: { width: "100%", display: "flex" },
                        }}
                    >
                        <div
                            style={{
                                width: "100%",
                                height: "100%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                padding: "0 20px",
                            }}
                        >
                            <span style={{ fontWeight: 700 }}>
                                Review Score ({exam.score ?? 0}/
                                {exam.maxScore ?? 100})
                            </span>
                            <IconChevronRight
                                size={18}
                                color={tColors.textMuted}
                            />
                        </div>
                    </Button>
                ) : isMissed ? (
                    <Button
                        fullWidth
                        h={48}
                        radius={radii.xl}
                        color="gray"
                        disabled
                        styles={{ root: { padding: 0 } }}
                    >
                        Closed
                    </Button>
                ) : isScheduled ? (
                    <Button
                        fullWidth
                        h={48}
                        radius={radii.xl}
                        color="gray"
                        variant="outline"
                        disabled
                        styles={{ root: { padding: 0, borderColor: tColors.border, color: tColors.textMuted } }}
                    >
                        Opens{" "}
                        {exam.startTime
                            ? new Date(exam.startTime).toLocaleString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                              })
                            : "soon"}
                    </Button>
                ) : (
                    <Button
                        fullWidth
                        h={48}
                        radius={radii.xl}
                        color="ocean"
                        onClick={() => onTakeExam(exam.id)}
                        styles={{
                            root: {
                                boxShadow: "0 4px 14px rgba(14,165,233,0.25)",
                                padding: 0,
                            },
                            inner: { width: "100%", display: "flex" },
                        }}
                    >
                        <div
                            style={{
                                width: "100%",
                                height: "100%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                padding: "0 20px",
                            }}
                        >
                            <span style={{ fontWeight: 700 }}>
                                Take Exam
                            </span>
                            <IconChevronRight
                                size={18}
                                style={{ opacity: 0.7 }}
                            />
                        </div>
                    </Button>
                )}
            </div>
        </div>
    );
}
