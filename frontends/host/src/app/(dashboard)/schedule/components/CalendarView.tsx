import React from "react";
import { ClassItem } from "@/modules/teacher/TeacherContext";

interface CalendarViewProps {
    days: Date[];
    timeSlots: number[];
    now: Date;
    getSlotClasses: (date: Date, hour: number) => ClassItem[];
    renderCard: (cls: ClassItem) => React.ReactNode;
}

export function CalendarView({
    days,
    timeSlots,
    now,
    getSlotClasses,
    renderCard,
}: CalendarViewProps) {
    return (
        <div className="flex-1 flex flex-col min-h-0">
            <div className="overflow-x-auto no-scrollbar flex-shrink-0 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
                <div className="min-w-[900px] w-full grid grid-cols-[80px_repeat(7,1fr)]">
                    <div className="p-3 flex items-center justify-center font-medium text-xs text-slate-500 border-r border-slate-200 dark:border-slate-800">
                        Time
                    </div>
                    {days.map((day, i) => {
                        const isToday =
                            now.toDateString() === day.toDateString();
                        return (
                            <div
                                key={i}
                                className={`p-3 text-center border-r border-slate-200 dark:border-slate-800 last:border-r-0 ${isToday ? "bg-sky-50 dark:bg-sky-900/10" : ""}`}
                            >
                                <p
                                    className={`text-xs font-medium mb-1 ${isToday ? "text-sky-600 dark:text-sky-400" : "text-slate-500"}`}
                                >
                                    {day.toLocaleDateString("default", {
                                        weekday: "short",
                                    })}
                                </p>
                                <p
                                    className={`text-lg font-semibold ${isToday ? "text-sky-600 dark:text-sky-400" : "text-slate-700 dark:text-slate-300"}`}
                                >
                                    {day.getDate()}
                                </p>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar overflow-x-auto bg-slate-50/50 dark:bg-slate-900">
                <div className="min-w-[900px] w-full">
                    {timeSlots.map((hour) => (
                        <div
                            key={hour}
                            className="grid grid-cols-[80px_repeat(7,1fr)] border-b border-slate-100 dark:border-slate-800/50 last:border-b-0"
                        >
                            <div className="p-3 text-right pr-4 font-medium text-slate-400 dark:text-slate-600 text-xs border-r border-slate-200 dark:border-slate-800">
                                {hour}:00
                            </div>
                            {days.map((day, i) => {
                                const slotClasses = getSlotClasses(day, hour);
                                return (
                                    <div
                                        key={i}
                                        className="h-[140px] overflow-y-auto no-scrollbar p-2 border-r border-slate-100 dark:border-slate-800/50 last:border-r-0 flex flex-col gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                                    >
                                        {slotClasses.map((cls) =>
                                            renderCard(cls),
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
