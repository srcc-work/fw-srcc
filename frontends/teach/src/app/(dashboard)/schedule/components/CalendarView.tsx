import React from "react";
import { ClassItem } from "@/modules/teacher/TeacherContext";

interface CalendarViewProps {
    days: Date[];
    timeSlots: number[];
    now: Date;
    getSlotClasses: (date: Date, hour: number) => ClassItem[];
    renderCard: (cls: ClassItem) => React.ReactNode;
}

/** Week as seven day lanes: each lane lists that day's sessions in time order,
 * grouped by hour label. Stacks one day per row on phones. */
export function CalendarView({ days, timeSlots, now, getSlotClasses, renderCard }: CalendarViewProps) {
    return (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7 items-start">
                {days.map((day) => {
                    const isToday = now.toDateString() === day.toDateString();
                    const slots = timeSlots
                        .map((hour) => ({ hour, items: getSlotClasses(day, hour) }))
                        .filter((s) => s.items.length > 0);
                    const total = slots.reduce((n, s) => n + s.items.length, 0);
                    return (
                        <section
                            key={day.toISOString()}
                            aria-label={day.toDateString()}
                            className={`rounded-xl border bg-white dark:bg-slate-900 overflow-hidden ${
                                isToday ? "border-[#11224E]" : "border-slate-200 dark:border-slate-800"
                            }`}
                        >
                            <header
                                className={`flex items-baseline justify-between px-3.5 py-2.5 border-b ${
                                    isToday
                                        ? "bg-[#11224E] text-white border-[#11224E]"
                                        : "border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white"
                                }`}
                            >
                                <span className="text-sm font-bold">
                                    {day.toLocaleDateString("default", { weekday: "short" })}{" "}
                                    <span className="tabular-nums">{day.getDate()}</span>
                                </span>
                                <span className={`text-xs ${isToday ? "text-white/70" : "text-slate-500"}`}>
                                    {total === 0 ? "Free" : `${total} ${total === 1 ? "class" : "classes"}`}
                                </span>
                            </header>
                            {total === 0 ? (
                                <p className="px-3.5 py-6 text-center text-xs text-slate-400">Nothing scheduled</p>
                            ) : (
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {slots.map((s) => (
                                        <div key={s.hour} className="flex gap-2.5 p-2.5">
                                            <span className="w-10 shrink-0 pt-1 text-[11px] font-semibold tabular-nums text-slate-400">
                                                {String(s.hour).padStart(2, "0")}:00
                                            </span>
                                            <div className="flex min-w-0 flex-1 flex-col gap-2">{s.items.map((cls) => renderCard(cls))}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>
        </div>
    );
}
