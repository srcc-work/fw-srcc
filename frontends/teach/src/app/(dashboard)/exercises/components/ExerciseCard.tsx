import React from "react";
import { motion } from "motion/react";
import { FileText, Trash1, Book4, ClockThree, UserMultiple1 } from "@tailgrids/icons";
import { Shield1Check, MenuFriesLeft1 } from "@tailgrids/icons";
import { colors, radii } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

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
            <div style={{ padding: 24 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                    <div
                        style={{
                            padding: 12,
                            borderRadius: radii.md,
                            background: isPublished ? colors.success : colors.warning,
                            color: "#FFFFFF",
                        }}
                    >
                        <FileText size={20} />
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span
                            style={{
                                padding: "4px 10px",
                                fontSize: 10,
                                fontWeight: 700,
                                borderRadius: radii.sm,
                                textTransform: "uppercase",
                                background: isPublished ? colors.success : colors.warning,
                                color: "#FFFFFF",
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
                                    background: scheduleState === "SCHEDULED" ? colors.warning : "#94A3B8",
                                    color: "#FFFFFF",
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
                            <Trash1 size={15} />
                        </button>
                    </div>
                </div>
                <p style={{ fontWeight: 700, fontSize: 18, marginBottom: 4, color: tColors.textPrimary }}>
                    {exam.title}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 16 }}>
                    <Book4 size={14} color={tColors.textMuted} />
                    <span style={{ fontSize: 14, color: tColors.textMuted }}>
                        {exam.courseTitle || "Unassigned"}
                    </span>
                </div>
                <div
                    style={{ display: "flex", alignItems: "center", gap: 16, paddingTop: 12, borderTop: `1px solid ${tColors.border}` }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <MenuFriesLeft1 size={14} color={tColors.textMuted} />
                        <span style={{ fontSize: 12, color: tColors.textMuted }}>
                            {exam.questionCount || 0} Qs
                        </span>
                    </div>
                    {exam.durationMinutes ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <ClockThree size={14} color={tColors.textMuted} />
                            <span style={{ fontSize: 12, color: tColors.textMuted }}>
                                {exam.durationMinutes} mins
                            </span>
                        </div>
                    ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <Shield1Check size={14} color={tColors.textMuted} />
                            <span style={{ fontSize: 12, color: tColors.textMuted }}>
                                Untimed
                            </span>
                        </div>
                    )}
                    <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: "auto" }}>
                        <UserMultiple1 size={14} color={tColors.textMuted} />
                        <span style={{ fontSize: 12, color: tColors.textMuted }}>
                            {exam.submissionCount} submission{exam.submissionCount === 1 ? "" : "s"}
                            {exam.submissionCount > 0 && typeof exam.averageScore === "number" && exam.maxScore > 0
                                ? ` · avg ${Math.round((exam.averageScore / exam.maxScore) * 100)}%`
                                : ""}
                        </span>
                    </div>
                </div>

                <div style={{ marginTop: 14 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: tColors.textMuted }}>
                            Completion rate
                        </span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: rateColor }}>
                            {exam.submissionCount === 0
                                ? "Not started"
                                : completionRate === null
                                  ? `${exam.submissionCount} submitted`
                                  : `${completionRate}%`}
                        </span>
                    </div>
                    <div style={{ height: 6, width: "100%", borderRadius: 9999, backgroundColor: isDark ? "rgba(148,163,184,0.15)" : "#F1F5F9", overflow: "hidden" }}>
                        <div
                            style={{
                                height: "100%",
                                borderRadius: 9999,
                                width: `${completionRate ?? (exam.submissionCount > 0 ? 100 : 0)}%`,
                                backgroundColor:
                                    exam.submissionCount === 0
                                        ? "#94A3B8"
                                        : (completionRate ?? 100) >= 70
                                          ? colors.success
                                          : (completionRate ?? 100) >= 35
                                            ? colors.warning
                                            : colors.danger,
                            }}
                        />
                    </div>
                </div>
            </div>
        </motion.div>
    );
}
