import React from "react";
import { Book4, UserMultiple1, ClockThree } from "@tailgrids/icons";
import { FileTextMultiple } from "@tailgrids/icons";
import { colors, radii } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

interface AssignmentCardProps {
    homework: {
        id: string;
        title: string;
        classTitle: string;
        dueAt: string;
        isPastDue: boolean;
        submissionCount: number;
        gradedCount: number;
    };
    onOpen: (id: string) => void;
}

export function AssignmentCard({ homework, onOpen }: AssignmentCardProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;

    const pendingCount = homework.submissionCount - homework.gradedCount;
    const statusLabel = homework.submissionCount === 0
        ? "No submissions yet"
        : pendingCount > 0
          ? `${pendingCount} to grade`
          : "All graded";
    const statusColor = homework.submissionCount === 0
        ? "#94A3B8"
        : pendingCount > 0
          ? colors.warning
          : colors.success;

    return (
        <button
            type="button"
            onClick={() => onOpen(homework.id)}
            className="text-left w-full"
            style={{
                backgroundColor: tColors.surfaceCard,
                border: `1px solid ${tColors.border}`,
                borderRadius: 14,
                overflow: "hidden",
                boxShadow: "0 1px 3px rgba(0,0,0,.04)",
            }}
        >
            <div style={{ padding: 24 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                    <div
                        style={{
                            padding: 12,
                            borderRadius: radii.md,
                            background: colors.primary,
                            color: "#FFFFFF",
                        }}
                    >
                        <FileTextMultiple size={20} />
                    </div>
                    <span
                        style={{
                            padding: "4px 10px",
                            fontSize: 10,
                            fontWeight: 700,
                            borderRadius: radii.sm,
                            textTransform: "uppercase",
                            background: statusColor,
                            color: "#FFFFFF",
                        }}
                    >
                        {statusLabel}
                    </span>
                </div>
                <p style={{ fontWeight: 700, fontSize: 18, marginBottom: 4, color: tColors.textPrimary }}>
                    {homework.title}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 16 }}>
                    <Book4 size={14} color={tColors.textMuted} />
                    <span style={{ fontSize: 14, color: tColors.textMuted }}>{homework.classTitle}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 16, paddingTop: 12, borderTop: `1px solid ${tColors.border}` }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <ClockThree size={14} color={tColors.textMuted} />
                        <span style={{ fontSize: 12, color: tColors.textMuted }}>
                            {homework.isPastDue ? "Was due" : "Due"} {new Date(homework.dueAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 4, marginLeft: "auto" }}>
                        <UserMultiple1 size={14} color={tColors.textMuted} />
                        <span style={{ fontSize: 12, color: tColors.textMuted }}>
                            {homework.submissionCount} submission{homework.submissionCount === 1 ? "" : "s"} · {homework.gradedCount} graded
                        </span>
                    </div>
                </div>
            </div>
        </button>
    );
}
