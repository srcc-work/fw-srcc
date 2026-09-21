"use client";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { ClockThree, Hat1, Calendar, Pencil1, Reload, CalendarTime } from "@tailgrids/icons";
import { Batch } from "../types";
import { batchWeeklyHours, seatsLeftTone } from "../utils";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { resolveChartColor } from "@/lib/chartColors";
import { Checkbox } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

const ACCENT_COLORS = ["ocean", "cyan"];

function accentForSubject(subject: string | null | undefined): string {
    if (!subject) return ACCENT_COLORS[0];
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash += subject.charCodeAt(i);
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

const SEAT_TONE_BG: Record<"danger" | "warning" | "success", string> = {
    danger: colors.danger,
    warning: "#B45309",
    success: colors.success,
};

function Badge({ children, color, variant = "filled", mono }: { children: React.ReactNode; color: string; variant?: "outline" | "filled"; mono?: boolean }) {
    const style: React.CSSProperties =
        variant === "outline"
            ? { backgroundColor: "transparent", color, border: `1px solid ${color}66` }
            : { backgroundColor: color, color: "#FFFFFF" };
    return (
        <span
            className={`inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 shrink-0 ${mono ? "font-mono" : ""}`}
            style={style}
        >
            {children}
        </span>
    );
}

export function BatchCard({
    batch,
    cohortName,
    onEdit,
    onViewSchedule,
    isSelected,
    selectable,
    selected,
    onToggleSelect,
    onRestore,
    restoring,
}: {
    batch: Batch;
    cohortName?: string;
    onEdit?: (batch: Batch) => void;
    onViewSchedule?: (batch: Batch) => void;
    isSelected?: boolean;
    selectable?: boolean;
    selected?: boolean;
    onToggleSelect?: (batchId: string) => void;
    onRestore?: (batch: Batch) => void;
    restoring?: boolean;
}) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const accent = accentForSubject(batch.subject);
    const accentHex = resolveChartColor(`${accent}.6`);

    const isFull = batch.studentCount >= batch.maxStudents;
    const capacityPct = batch.maxStudents > 0 ? Math.min(100, (batch.studentCount / batch.maxStudents) * 100) : 0;
    const seats = seatsLeftTone(batch.studentCount, batch.maxStudents);
    const hoursPerWeek = batchWeeklyHours(batch);

    return (
        <div
            className="group p-4 rounded-2xl shadow-sm hover:shadow-md transition-all duration-150 flex gap-3"
            style={{
                backgroundColor: c.surfaceCard,
                border: isSelected ? `2px solid ${colors.secondary}` : `1px solid ${c.border}`,
            }}
        >
            {selectable && (
                <div className="mt-0.5">
                    <Checkbox checked={!!selected} onChange={() => onToggleSelect?.(batch.id)} />
                </div>
            )}
            <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                style={{ backgroundColor: accentHex, color: "#FFFFFF" }}
            >
                <Hat1 size={17} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between mb-3 flex-wrap gap-2">
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-base" style={{ color: c.textPrimary }}>
                                {batch.name}
                            </p>
                            {(cohortName || batch.sectionName) && (
                                <Badge color="#64748B" variant="outline">
                                    {cohortName || "Cohort"}{batch.sectionName ? ` · Section ${batch.sectionName}` : ""}
                                </Badge>
                            )}
                            {batch.isDeleted && (
                                <Badge color={colors.danger} variant="filled">
                                    Deleted{batch.deletedAt ? ` · ${new Date(batch.deletedAt).toLocaleDateString()}` : ""}
                                </Badge>
                            )}
                            {batch.isCompleted ? (
                                <Badge color="#64748B">Completed</Badge>
                            ) : isFull ? (
                                <Badge color={colors.secondary} variant="filled">Full</Badge>
                            ) : (
                                <Badge color={colors.success}>Active</Badge>
                            )}
                        </div>
                        <div className="flex gap-2 mt-1">
                            <Badge color={accentHex}>{batch.subject}</Badge>
                            <Badge color={resolveChartColor("cyan.6")}>{batch.grade}</Badge>
                        </div>
                        {batch.description && (
                            <p className="text-xs mt-1.5 line-clamp-2" style={{ color: c.textMuted }}>
                                {batch.description}
                            </p>
                        )}
                    </div>
                    <div className="flex gap-6">
                        <div className="text-center">
                            <div className="flex gap-1 justify-center items-center">
                                <Hat1 size={14} style={{ color: c.textMuted }} />
                                <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>
                                    {batch.teacherName}
                                </p>
                                {batch.teacherId && (
                                    <Badge color="#64748B" variant="outline" mono>
                                        {shortId(batch.teacherId)}
                                    </Badge>
                                )}
                            </div>
                            <p className="text-xs" style={{ color: c.textMuted }}>Teacher</p>
                        </div>
                        {onEdit && (
                            <Tooltip label="Edit batch">
                                <button
                                    onClick={() => onEdit(batch)}
                                    aria-label="Edit batch"
                                    className="rounded-lg p-2 h-fit hover:opacity-75 text-white"
                                    style={{ backgroundColor: c.textMuted }}
                                >
                                    <Pencil1 size={16} />
                                </button>
                            </Tooltip>
                        )}
                        {onRestore && (
                            <Button
                                size="xs"
                                color="teal"
                                variant="outline"
                                leftSection={<Reload size={14} />}
                                loading={restoring}
                                onClick={() => onRestore(batch)}
                            >
                                Restore
                            </Button>
                        )}
                    </div>
                </div>

                <div className="flex flex-col gap-1.5 mb-3">
                    {batch.startDate && (
                        <div className="flex items-center gap-2">
                            <Calendar size={14} style={{ color: c.textMuted }} />
                            <p className="text-xs" style={{ color: c.textMuted }}>
                                Starts {new Date(batch.startDate).toLocaleDateString()}
                                {batch.endDate ? ` · Ends ${new Date(batch.endDate).toLocaleDateString()}` : " · Runs indefinitely"}
                            </p>
                        </div>
                    )}
                    {hoursPerWeek > 0 && (
                        <div className="flex items-center gap-2">
                            <ClockThree size={14} style={{ color: c.textMuted }} />
                            <p className="text-xs" style={{ color: c.textMuted }}>
                                {hoursPerWeek} Hrs/wk scheduled
                            </p>
                        </div>
                    )}
                </div>

                <div className="mb-3">
                    <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                        <span className="text-xs" style={{ color: c.textMuted }}>Capacity</span>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold" style={{ color: isFull ? colors.secondary : c.textPrimary }}>
                                {batch.studentCount}/{batch.maxStudents} Enrolled
                            </span>
                            <span
                                className="text-[10px] font-bold px-2 py-0.5 rounded text-white"
                                style={{ backgroundColor: SEAT_TONE_BG[seats.tone] }}
                            >
                                {seats.label}
                            </span>
                        </div>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: colorScheme === "dark" ? "#1E293B" : "#F1F5F9" }}>
                        <div
                            className="h-full rounded-full transition-[width] duration-300"
                            style={{ width: `${capacityPct}%`, backgroundColor: isFull ? colors.secondary : accentHex }}
                        />
                    </div>
                </div>

                {batch.students && batch.students.length > 0 && (
                    <div className="mt-3 mb-3">
                        <p className="text-xs font-semibold uppercase mb-2" style={{ color: c.textMuted }}>
                            Students ({batch.students.length})
                        </p>
                        <div className="flex gap-2 flex-wrap">
                            {batch.students.map((s) => (
                                <div
                                    key={s.id}
                                    className="flex items-center gap-2 px-3 py-1 rounded-xl"
                                    style={{ backgroundColor: `${colors.primary}0D`, border: `1px solid ${colors.primary}1A` }}
                                >
                                    <div
                                        className="w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px]"
                                        style={{ backgroundColor: colors.primary, color: "#FFFFFF" }}
                                    >
                                        {(s.name || s.email || "?")[0].toUpperCase()}
                                    </div>
                                    <p className="text-xs" style={{ color: c.textPrimary }}>
                                        {s.name || s.email}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {onViewSchedule && (
                    <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: c.border }}>
                        <button
                            onClick={() => onViewSchedule(batch)}
                            className="text-xs font-bold flex items-center gap-1.5 hover:opacity-75"
                            style={{ color: isSelected ? colors.secondary : colors.primary }}
                        >
                            <CalendarTime size={16} />
                            <span>{isSelected ? "Viewing Weekly Schedule" : "View Weekly Schedule"}</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
