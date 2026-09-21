import React from "react";
import { ClassItem } from "@/modules/student/StudentContext";
import {
    Calendar as CalendarDays,
    ClockThree as Clock,
    Video,
    User2 as User,
    CheckCircle1 as IconUserCheck,
} from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { Timeline, TimelineItemDef } from "@/components/ui/Timeline";

interface ListViewProps {
    classes: ClassItem[];
    getStatus: (cls: ClassItem) => string;
    statusFilter: string;
    onJoin: (id: string) => void;
    /** Opens the student's own attendance summary for a completed class. */
    onViewAttendance?: (id: string) => void;
    onViewNotes?: (classId: string) => void;
    onViewHomework?: (classId: string) => void;
}

function formatCountdown(target: Date, now: Date) {
    const diffMs = target.getTime() - now.getTime();
    if (diffMs <= 0) return "Now";
    const diffMin = Math.round(diffMs / 60000);
    if (diffMin < 60) return `In ${diffMin}m`;
    const diffHr = Math.floor(diffMin / 60);
    const isSameDay = target.toDateString() === now.toDateString();
    if (isSameDay) return `In ${diffHr}h ${diffMin % 60}m`;
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (target.toDateString() === tomorrow.toDateString()) return "Tomorrow";
    return target.toLocaleDateString("en-US", { weekday: "short" });
}

function WeekGlanceSidebar({ classes, upcoming, now }: { classes: ClassItem[]; upcoming: ClassItem[]; now: Date }) {
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 7);

    const weekClasses = classes.filter((c) => {
        const d = new Date(c.scheduledFor);
        return d >= startOfWeek && d < endOfWeek;
    });
    const totalMinutes = weekClasses.reduce((sum, c) => sum + (c.duration || 0), 0);
    const todayCount = classes.filter((c) => new Date(c.scheduledFor).toDateString() === now.toDateString()).length;
    const nextUp = upcoming.slice(0, 3);

    const dayCells = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        const count = weekClasses.filter((c) => new Date(c.scheduledFor).toDateString() === d.toDateString()).length;
        const isToday = d.toDateString() === now.toDateString();
        return { d, count, isToday };
    });

    return (
        <div className="flex flex-col gap-4">
            <div className="bg-white dark:bg-[#0B1121] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    This Week at a Glance
                </h3>
                <div className="grid grid-cols-7 gap-1 mb-4">
                    {dayCells.map(({ d, count, isToday }) => (
                        <div key={d.toDateString()} className="flex flex-col items-center gap-1">
                            <span className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                                {d.toLocaleDateString("en-US", { weekday: "narrow" })}
                            </span>
                            <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold ${
                                    isToday
                                        ? "bg-[#F87B1B] text-white"
                                        : count > 0
                                          ? "bg-[#11224E] text-white"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-600"
                                }`}
                            >
                                {d.getDate()}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="flex flex-col gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500 dark:text-slate-400">Classes today</span>
                        <span className="font-bold text-slate-900 dark:text-white">{todayCount}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500 dark:text-slate-400">This week</span>
                        <span className="font-bold text-slate-900 dark:text-white">{weekClasses.length} classes</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500 dark:text-slate-400">Hours scheduled</span>
                        <span className="font-bold text-slate-900 dark:text-white">{(totalMinutes / 60).toFixed(1)}h</span>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-[#0B1121] rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                    Next Up
                </h3>
                {nextUp.length === 0 ? (
                    <p className="text-sm italic text-slate-400 dark:text-slate-500">Nothing else scheduled.</p>
                ) : (
                    <div className="flex flex-col gap-3">
                        {nextUp.map((cls, i) => {
                            const start = new Date(cls.scheduledFor);
                            return (
                                <div key={cls.id} className="flex items-start gap-3">
                                    <span className="w-5 h-5 shrink-0 rounded-full bg-[#11224E] text-white text-[10px] font-bold flex items-center justify-center mt-0.5">
                                        {i + 1}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                                            {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                                        </p>
                                        <p className="text-xs text-slate-400 dark:text-slate-500">
                                            {start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                        </p>
                                    </div>
                                    <span className="shrink-0 text-[10px] font-bold text-[#F87B1B] whitespace-nowrap mt-0.5">
                                        {formatCountdown(start, now)}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

function dayLabel(d: Date, now: Date) {
    const isSameDay = (a: Date, b: Date) =>
        a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (isSameDay(d, now)) return `Today, ${dateStr}`;
    if (isSameDay(d, tomorrow)) return `Tomorrow, ${dateStr}`;
    return `${d.toLocaleDateString("en-US", { weekday: "long" })}, ${dateStr}`;
}

function ClassCard({
    cls,
    status,
    onJoin,
    onViewAttendance,
    onViewNotes,
    onViewHomework,
}: {
    cls: ClassItem;
    status: string;
    onJoin: (id: string) => void;
    onViewAttendance?: (id: string) => void;
    onViewNotes?: (classId: string) => void;
    onViewHomework?: (classId: string) => void;
}) {
    const startTime = new Date(cls.scheduledFor);
    const isCurrent = status === "CURRENT";
    const isCompleted = status === "COMPLETED";
    const isExpired = status === "EXPIRED";

    return (
        <div
            id={`class-${cls.classId || cls.id}`}
            className="relative bg-white dark:bg-[#0B1121] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm hover:shadow-md transition-all"
        >
            <div className="absolute top-5 right-5">
                <span
                    className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md text-white ${
                        isCompleted
                            ? "bg-emerald-600"
                            : isCurrent
                              ? "bg-[#F87B1B]"
                              : isExpired
                                ? "bg-slate-400 dark:bg-slate-600"
                                : "bg-slate-500 dark:bg-slate-600"
                    }`}
                >
                    {status}
                </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-6 pr-20 sm:pr-24">
                <div
                    className={`w-16 h-16 shrink-0 rounded-2xl flex flex-col items-center justify-center font-bold ${
                        isCurrent
                            ? "bg-[#F87B1B] text-white shadow-inner"
                            : "bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border border-slate-100 dark:border-slate-800"
                    }`}
                >
                    <span className="text-[11px] uppercase tracking-wide">
                        {startTime.toLocaleString("en-US", { month: "short" })}
                    </span>
                    <span className="text-2xl leading-none mt-0.5">{startTime.getDate()}</span>
                </div>

                <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-3 mb-1.5">
                        <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                            {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                        </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500 dark:text-slate-400 font-medium">
                        <span className="flex items-center gap-1.5">
                            <Clock className="w-4 h-4" />{" "}
                            {cls.startTime ||
                                startTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="flex items-center gap-1.5">
                            <Video className="w-4 h-4" /> {cls.duration} mins
                        </span>
                        {cls.teacherName && (
                            <span className="flex items-center gap-1.5 ml-2">
                                <User className="w-4 h-4" /> {cls.teacherName}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            <div className="mt-6 p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-100 dark:border-slate-700/50 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div className="flex-1 min-w-0">
                    <h5 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider">
                        Session Agenda
                    </h5>
                    {cls.agenda ? (
                        <p className="text-sm text-slate-600 dark:text-slate-400 pr-4">{cls.agenda}</p>
                    ) : (
                        <p className="text-sm italic text-slate-400 dark:text-slate-500">
                            No agenda provided for this session.
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-3 shrink-0 sm:self-end mt-2 sm:mt-0">
                    <Button
                        variant="default"
                        size="sm"
                        onClick={() => onViewNotes?.(cls.classId || cls.id)}
                    >
                        Notes
                    </Button>
                    <Button
                        variant="default"
                        size="sm"
                        onClick={() => onViewHomework?.(cls.classId || cls.id)}
                    >
                        Homework
                    </Button>
                    {isCurrent && (
                        <Button
                            onClick={() => onJoin(cls.id)}
                            variant="filled"
                            size="sm"
                            leftSection={<span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>}
                        >
                            Join Live Session
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

export function ListView({ classes, getStatus, statusFilter, onJoin, onViewAttendance, onViewNotes, onViewHomework }: ListViewProps) {
    const now = new Date();

    const matchesFilter = (status: string) =>
        statusFilter === "ALL" ||
        status === statusFilter ||
        (statusFilter === "SCHEDULED" && status === "CURRENT");

    const upcoming = classes
        .filter((c) => {
            const status = getStatus(c);
            return (status === "CURRENT" || status === "SCHEDULED") && matchesFilter(status);
        })
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());

    const past = classes
        .filter((c) => {
            const status = getStatus(c);
            return (status === "COMPLETED" || status === "EXPIRED") && matchesFilter(status);
        })
        .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());

    const dayGroups = new Map<string, { date: Date; items: ClassItem[] }>();
    upcoming.forEach((c) => {
        const d = new Date(c.scheduledFor);
        const key = d.toDateString();
        if (!dayGroups.has(key)) dayGroups.set(key, { date: d, items: [] });
        dayGroups.get(key)!.items.push(c);
    });

    const timelineItems: TimelineItemDef[] = Array.from(dayGroups.values()).map(({ date, items }) => {
        const isToday = date.toDateString() === now.toDateString();
        return {
            id: date.toDateString(),
            time: dayLabel(date, now),
            dotColor: isToday ? "ocean" : "gray",
            isNow: isToday && items.some((c) => getStatus(c) === "CURRENT"),
            content: (
                <div className="space-y-4">
                    {items.map((cls) => (
                        <ClassCard
                            key={cls.id}
                            cls={cls}
                            status={getStatus(cls)}
                            onJoin={onJoin}
                            onViewAttendance={onViewAttendance}
                            onViewNotes={onViewNotes}
                            onViewHomework={onViewHomework}
                        />
                    ))}
                </div>
            ),
        };
    });

    return (
        <div className="flex-1 p-4 sm:p-6 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-10">
                {timelineItems.length > 0 && (
                    <Timeline items={timelineItems} emptyMessage="No upcoming classes." />
                )}

                {upcoming.length === 0 && past.length === 0 && (
                    <div className="py-20 flex flex-col items-center justify-center text-slate-500">
                        <CalendarDays size={48} className="mb-4 opacity-20" />
                        <p>No classes scheduled.</p>
                    </div>
                )}

                {past.length > 0 && (
                    <div>
                        <p className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider text-center mb-4">
                            Past Classes
                        </p>
                        <div className="bg-white dark:bg-[#0B1121] rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                            {past.map((cls) => {
                                const status = getStatus(cls);
                                const isCompleted = status === "COMPLETED";
                                const d = new Date(cls.scheduledFor);
                                return (
                                    <div
                                        key={cls.id}
                                        id={`class-${cls.classId || cls.id}`}
                                        className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 px-5 py-3.5"
                                    >
                                        <div className="flex items-center gap-4 flex-nowrap" style={{ minWidth: 0, flex: 1, width: "100%" }}>
                                            <span className="text-xs text-slate-400 dark:text-slate-500 shrink-0" style={{ width: 70 }}>
                                                {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                            </span>
                                            <div style={{ minWidth: 0 }}>
                                                <p className="text-sm font-semibold truncate text-slate-700 dark:text-slate-300">
                                                    {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                                                </p>
                                                {cls.teacherName && (
                                                    <p className="text-xs text-slate-400 dark:text-slate-500 truncate">
                                                        {cls.teacherName}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 flex-nowrap shrink-0">
                                            <Button
                                                onClick={() => onViewNotes?.(cls.classId || cls.id)}
                                                variant="subtle"
                                                color="gray"
                                                size="xs"
                                            >
                                                Notes
                                            </Button>
                                            <Button
                                                onClick={() => onViewHomework?.(cls.classId || cls.id)}
                                                variant="subtle"
                                                color="gray"
                                                size="xs"
                                            >
                                                Homework
                                            </Button>
                                            {isCompleted && onViewAttendance && (
                                                <Button
                                                    onClick={() => onViewAttendance(cls.id)}
                                                    variant="subtle"
                                                    size="xs"
                                                    leftSection={<IconUserCheck size={13} />}
                                                >
                                                    Attendance
                                                </Button>
                                            )}
                                            {isCompleted ? (
                                                <Link
                                                    href={`/recordings/${cls.id}`}
                                                    className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5"
                                                >
                                                    <Video size={13} />
                                                    View Recording
                                                </Link>
                                            ) : (
                                                <span className="text-xs italic text-slate-400">Expired</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            <div className="lg:col-span-4 lg:sticky lg:top-20 lg:self-start">
                <WeekGlanceSidebar classes={classes} upcoming={upcoming} now={now} />
            </div>
            </div>
        </div>
    );
}
