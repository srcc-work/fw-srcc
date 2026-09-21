import React from "react";
import {
    Pencil1 as IconClipboardList,
    ChevronRight as IconChevronRight,
    StarIcon as IconTrophy,
    CheckCircle1 as IconCircleCheck,
    ClockThree as IconClock,
    OpenBook as IconBook,
    QuestionMarkCircle as IconList,
    Shield1Check as IconShield,
} from "@tailgrids/icons";
import { ExamItem } from "@/modules/student/StudentContext";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                    <div
                        style={{
                            padding: 14,
                            borderRadius: 16,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            backgroundColor: isCompleted
                                ? colors.success
                                : colors.primary,
                            color: "#FFFFFF",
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
                                color: "#FFFFFF",
                                backgroundColor: colors.success,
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
                                color: "#FFFFFF",
                                backgroundColor: colors.danger,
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
                                color: "#FFFFFF",
                                backgroundColor: "#B45309",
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
                                color: "#FFFFFF",
                                backgroundColor: colors.primary,
                                borderRadius: 9999,
                            }}
                        >
                            <IconClock size={14} /> Not Started
                        </span>
                    )}
                </div>

                <div style={{ flex: 1 }}>
                    <p
                        style={{ fontWeight: 800, fontSize: 20, marginBottom: 12, color: tColors.textPrimary, lineHeight: 1.2 }}
                    >
                        {exam.title}
                    </p>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                        <IconBook size={16} color={tColors.textMuted} />
                        <p
                            style={{ fontSize: 14, fontWeight: 500, color: tColors.textMuted }}
                        >
                            {exam.subject
                                ? `${exam.subject} · ${exam.courseTitle || exam.classTitle || "General Practice"}`
                                : exam.courseTitle ||
                                  exam.classTitle ||
                                  "General Practice"}
                            {exam.endTime &&
                                ` · Due ${new Date(exam.endTime).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                        </p>
                    </div>
                </div>

                <div
                    style={{
                        marginTop: 16,
                        paddingTop: 16,
                        borderTop: `1px solid ${tColors.border}`,
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 12,
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <IconList size={16} color={tColors.textMuted} />
                        <p
                            style={{ fontSize: 14, fontWeight: 500, color: tColors.textMuted }}
                        >
                            {exam.questionCount || 0} Qs
                        </p>
                    </div>
                    {exam.durationMinutes ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <IconClock size={16} color={tColors.textMuted} />
                            <p
                                style={{ fontSize: 14, fontWeight: 500, color: tColors.textMuted }}
                            >
                                {exam.durationMinutes} mins
                            </p>
                        </div>
                    ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <IconShield size={16} color={tColors.textMuted} />
                            <p
                                style={{ fontSize: 14, fontWeight: 500, color: tColors.textMuted }}
                            >
                                Untimed
                            </p>
                        </div>
                    )}
                </div>
            </div>

            <div
                style={{
                    padding: 24,
                    backgroundColor: tColors.surface,
                    borderTop: `1px solid ${tColors.border}`,
                }}
            >
                {isCompleted ? (
                    <button
                        onClick={() => onViewResult(exam.id)}
                        className="w-full rounded-full transition-colors"
                        style={{
                            height: 48,
                            border: `1px solid ${tColors.border}`,
                            backgroundColor: tColors.surfaceCard,
                            color: tColors.textPrimary,
                            padding: 0,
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
                    </button>
                ) : isMissed ? (
                    <button
                        disabled
                        className="w-full rounded-full"
                        style={{ height: 48, padding: 0, backgroundColor: "#94A3B8", color: "#fff", cursor: "not-allowed" }}
                    >
                        Closed
                    </button>
                ) : isScheduled ? (
                    <button
                        disabled
                        className="w-full rounded-full"
                        style={{ height: 48, padding: 0, border: `1px solid ${tColors.border}`, color: tColors.textMuted, cursor: "not-allowed" }}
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
                    </button>
                ) : (
                    <button
                        onClick={() => onTakeExam(exam.id)}
                        className="w-full rounded-full"
                        style={{
                            height: 48,
                            padding: 0,
                            backgroundColor: colors.primary,
                            color: "#fff",
                            boxShadow: "0 4px 14px rgba(14,165,233,0.25)",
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
                    </button>
                )}
            </div>
        </div>
    );
}
