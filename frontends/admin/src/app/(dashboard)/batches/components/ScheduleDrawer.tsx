"use client";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Close, ClockThree, Pencil1 } from "@tailgrids/icons";
import { colors } from "@/theme/tokens";
import { Batch } from "../types";
import { orderedDays, batchWeeklyHours } from "../utils";

const DAY_LABEL: Record<string, string> = {
    monday: "Monday",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday",
};

export function ScheduleDrawer({ batch, cohortName, onClose, onEdit }: { batch: Batch; cohortName?: string; onClose: () => void; onEdit?: (batch: Batch) => void }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const days = orderedDays(batch.availability);
    const hoursPerWeek = batchWeeklyHours(batch);

    return (
        <div
            className="rounded-xl p-5 flex flex-col gap-4 sticky top-6"
            style={{ backgroundColor: c.surfaceCard, border: `2px solid ${c.border}` }}
        >
            <div className="flex items-start justify-between pb-3 border-b" style={{ borderColor: c.border }}>
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span
                            className="text-[10px] font-extrabold px-2 py-0.5 rounded tracking-wide uppercase"
                            style={{ backgroundColor: colors.secondary, color: "#FFFFFF" }}
                        >
                            Weekly Schedule
                        </span>
                        {cohortName && (
                            <span className="text-xs font-semibold" style={{ color: c.textMuted }}>
                                {cohortName}{batch.sectionName ? ` · Section ${batch.sectionName}` : ""}
                            </span>
                        )}
                    </div>
                    <h3 className="text-base font-extrabold" style={{ color: colors.primary }}>
                        {batch.name}
                    </h3>
                </div>
                <button
                    onClick={onClose}
                    aria-label="Close schedule drawer"
                    className="p-1.5 rounded-lg hover:opacity-75"
                    style={{ color: c.textMuted }}
                >
                    <Close size={18} />
                </button>
            </div>

            <div
                className="rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                style={{ backgroundColor: colors.primary, color: "#FFFFFF" }}
            >
                <div className="flex items-center gap-2">
                    <ClockThree size={16} style={{ color: colors.secondary }} />
                    <span className="font-medium">{hoursPerWeek} Hrs/wk · {days.length} day{days.length === 1 ? "" : "s"} scheduled</span>
                </div>
                <span className="bg-white/10 px-2 py-0.5 rounded text-[11px] font-bold">
                    {batch.teacherName || "Unassigned"}
                </span>
            </div>

            {days.length === 0 ? (
                <div className="text-center py-8">
                    <p className="text-sm" style={{ color: c.textMuted }}>No weekly schedule set for this batch yet.</p>
                </div>
            ) : (
                <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                    {days.map(({ day, slots }) => (
                        <div
                            key={day}
                            className="rounded-lg p-2.5"
                            style={{ backgroundColor: colorScheme === "dark" ? "#1E293B" : "#F8FAFC", border: `1px solid ${c.border}` }}
                        >
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: colors.primary }}>
                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colors.primary }} />
                                    {DAY_LABEL[day] || day}
                                </span>
                                <span className="text-[10px] font-semibold" style={{ color: c.textMuted }}>
                                    {slots.length} session{slots.length === 1 ? "" : "s"}
                                </span>
                            </div>
                            <div className="space-y-1.5">
                                {slots.map((s, i) => (
                                    <div
                                        key={i}
                                        className="p-2 rounded flex items-center justify-between text-xs"
                                        style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}
                                    >
                                        <span className="font-medium" style={{ color: c.textPrimary }}>{batch.subject}</span>
                                        <span
                                            className="font-bold text-[10px] px-2 py-0.5 rounded text-white"
                                            style={{ backgroundColor: "#B45309" }}
                                        >
                                            {s.from} - {s.to}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {onEdit && (
                <div className="pt-2 border-t flex items-center justify-end" style={{ borderColor: c.border }}>
                    <button
                        onClick={() => onEdit(batch)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg shadow-sm transition active:scale-95"
                        style={{ backgroundColor: colors.secondary, color: "#FFFFFF" }}
                    >
                        <Pencil1 size={16} />
                        <span>Edit Schedule</span>
                    </button>
                </div>
            )}
        </div>
    );
}
