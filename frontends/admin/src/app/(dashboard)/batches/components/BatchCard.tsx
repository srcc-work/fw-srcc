"use client";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Pencil1, Reload, CalendarTime, ChevronDown } from "@tailgrids/icons";
import { Batch } from "../types";
import { batchWeeklyHours, seatsLeftTone } from "../utils";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { Checkbox } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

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

/** Bordered list surface that holds `BatchCard` rows - one container with
 * hairline separators instead of a stack of individually boxed cards. */
export function BatchList({ children }: { children: React.ReactNode }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <div className="rounded-2xl overflow-hidden divide-y" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}`, borderColor: c.border }}>
            {children}
        </div>
    );
}

/** One batch as a dense roster row: identity | teacher | schedule | capacity | actions. */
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

    const isFull = batch.studentCount >= batch.maxStudents;
    const capacityPct = batch.maxStudents > 0 ? Math.min(100, (batch.studentCount / batch.maxStudents) * 100) : 0;
    const seats = seatsLeftTone(batch.studentCount, batch.maxStudents);
    const hoursPerWeek = batchWeeklyHours(batch);
    const students = batch.students ?? [];

    return (
        <div className="px-4 py-3.5 transition-colors" style={{ borderColor: c.border, backgroundColor: isSelected ? c.surface : "transparent" }}>
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] gap-x-5 gap-y-2 items-center">
                <div className="flex items-start gap-3 min-w-0">
                    {selectable && (
                        <div className="mt-0.5">
                            <Checkbox checked={!!selected} onChange={() => onToggleSelect?.(batch.id)} />
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm truncate" style={{ color: c.textPrimary }}>{batch.name}</p>
                            {batch.isDeleted && (
                                <Badge color={colors.danger}>Deleted{batch.deletedAt ? ` · ${new Date(batch.deletedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}` : ""}</Badge>
                            )}
                            {batch.isCompleted ? (
                                <Badge color="#64748B">Completed</Badge>
                            ) : isFull ? (
                                <Badge color={colors.secondary}>Full</Badge>
                            ) : (
                                <Badge color={colors.success}>Active</Badge>
                            )}
                        </div>
                        <p className="text-xs mt-0.5 truncate" style={{ color: c.textMuted }}>
                            {[batch.subject, batch.grade, cohortName ? `${cohortName}${batch.sectionName ? ` · Section ${batch.sectionName}` : ""}` : null].filter(Boolean).join(" · ")}
                        </p>
                        {batch.description && (
                            <p className="text-xs mt-1 line-clamp-1" style={{ color: c.textMuted }}>{batch.description}</p>
                        )}
                    </div>
                </div>

                <div className="min-w-0">
                    <p className="text-sm truncate" style={{ color: c.textPrimary }}>{batch.teacherName}</p>
                    <p className="text-xs font-mono" style={{ color: c.textMuted }}>{batch.teacherId ? `ID ${shortId(batch.teacherId)}` : "Teacher"}</p>
                </div>

                <div className="text-xs min-w-0" style={{ color: c.textMuted }}>
                    {batch.startDate ? (
                        <p className="truncate">
                            {new Date(batch.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} - {batch.endDate ? new Date(batch.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "open-ended"}
                        </p>
                    ) : (
                        <p>No start date</p>
                    )}
                    {hoursPerWeek > 0 && <p className="mt-0.5">{hoursPerWeek} hrs/wk</p>}
                </div>

                <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold tabular-nums" style={{ color: isFull ? colors.secondary : c.textPrimary }}>
                            {batch.studentCount}/{batch.maxStudents}
                        </span>
                        <span className="text-[11px] font-medium" style={{ color: SEAT_TONE_BG[seats.tone] }}>{seats.label}</span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: c.border }}>
                        <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${capacityPct}%`, backgroundColor: isFull ? colors.secondary : colors.primary }} />
                    </div>
                </div>

                <div className="flex items-center gap-1.5 md:justify-end">
                    {onViewSchedule && (
                        <Tooltip label={isSelected ? "Hide weekly schedule" : "View weekly schedule"}>
                            <button
                                type="button"
                                onClick={() => onViewSchedule(batch)}
                                aria-label="Toggle weekly schedule"
                                aria-pressed={!!isSelected}
                                className="rounded-full p-2"
                                style={{ backgroundColor: isSelected ? colors.primary : "transparent", color: isSelected ? "#FFFFFF" : c.textMuted, border: `1px solid ${isSelected ? colors.primary : c.border}` }}
                            >
                                <CalendarTime size={15} />
                            </button>
                        </Tooltip>
                    )}
                    {onEdit && (
                        <Tooltip label="Edit batch">
                            <button
                                type="button"
                                onClick={() => onEdit(batch)}
                                aria-label="Edit batch"
                                className="rounded-full p-2"
                                style={{ color: c.textMuted, border: `1px solid ${c.border}` }}
                            >
                                <Pencil1 size={15} />
                            </button>
                        </Tooltip>
                    )}
                    {onRestore && (
                        <Button size="xs" color="primary" variant="outline" leftSection={<Reload size={14} />} loading={restoring} onClick={() => onRestore(batch)}>
                            Restore
                        </Button>
                    )}
                </div>
            </div>

            {students.length > 0 && (
                <details className="group mt-2 md:pl-7">
                    <summary className="flex items-center gap-1 cursor-pointer list-none text-xs font-medium select-none" style={{ color: c.textMuted }}>
                        <ChevronDown size={14} className="transition-transform group-open:rotate-180" />
                        {students.length} student{students.length === 1 ? "" : "s"}
                    </summary>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: c.textPrimary }}>
                        {students.map((s) => s.name || s.email).join(" · ")}
                    </p>
                </details>
            )}
        </div>
    );
}
