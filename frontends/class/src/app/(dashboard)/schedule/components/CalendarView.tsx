import React from "react";
import { ClassItem } from "@/modules/student/StudentContext";

interface CalendarViewProps {
    days: Date[];
    timeSlots: number[];
    now: Date;
    getSlotClasses: (date: Date, hour: number) => ClassItem[];
    renderCard: (cls: ClassItem) => React.ReactNode;
}

/** Week board: one column per day, sessions stacked in time order. No hourly
 * grid - a day's height follows how many classes it actually has. */
export function CalendarView({ days, timeSlots, now, getSlotClasses, renderCard }: CalendarViewProps) {
    return (
        <div className="flex-1 overflow-x-auto p-4 sm:p-6">
            <div className="grid min-w-[960px] grid-cols-7 gap-3">
                {days.map((day) => {
                    const isToday = now.toDateString() === day.toDateString();
                    const sessions = timeSlots.flatMap((hour) => getSlotClasses(day, hour));
                    return (
                        <section
                            key={day.toDateString()}
                            className={`flex min-h-[18rem] flex-col rounded-xl border bg-white dark:bg-slate-900 ${
                                isToday ? "border-[#11224E] dark:border-slate-500" : "border-slate-200 dark:border-slate-800"
                            }`}
                        >
                            <header
                                className={`flex items-baseline justify-between gap-2 rounded-t-xl px-3 py-2.5 ${
                                    isToday ? "bg-[#11224E] text-white" : "bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300"
                                }`}
                            >
                                <span className="text-xs font-semibold uppercase tracking-wider">
                                    {day.toLocaleDateString("default", { weekday: "short" })}
                                </span>
                                <span className="text-lg font-bold tabular-nums">{day.getDate()}</span>
                            </header>
                            <div className="flex flex-1 flex-col gap-2 p-2">
                                {sessions.length === 0 ? (
                                    <p className="m-auto text-xs text-slate-400">Free day</p>
                                ) : (
                                    sessions.map((cls) => <React.Fragment key={cls.id}>{renderCard(cls)}</React.Fragment>)
                                )}
                            </div>
                        </section>
                    );
                })}
            </div>
        </div>
    );
}
