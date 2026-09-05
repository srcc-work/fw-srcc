import React from "react";
import { ClassItem } from "@/modules/teacher/TeacherContext";
import {
    IconCalendar as CalendarDays,
    IconClock as Clock,
    IconVideo as Video,
    IconFileText as FileText,
    IconUserCheck as UserCheck,
    IconClipboardCheck as ClipboardCheck,
} from "@tabler/icons-react";
import Link from "next/link";
import { Timeline, TimelineItemDef } from "@/components/ui/Timeline";

type SetAgendaTarget = (target: {
    classId: string;
    courseId: string;
    timetableId: string;
    agenda: string;
}) => void;

interface ListViewProps {
    classes: ClassItem[];
    getStatus: (cls: ClassItem) => string;
    statusFilter: string;
    onJoin: (id: string, title?: string) => void;
    setAgendaTarget: SetAgendaTarget;
    setAgendaModalOpen: (open: boolean) => void;
    onViewHomework?: (classId: string) => void;
    onViewReport?: (classId: string, title: string) => void;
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

function countdownLabel(startTime: Date, now: Date) {
    const diffMs = startTime.getTime() - now.getTime();
    if (diffMs <= 0) return null;
    const mins = Math.round(diffMs / 60000);
    if (mins < 60) return `Starting in ${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `Starting in ${hrs}h ${rem}m`;
}

function ClassCard({
    cls,
    status,
    now,
    onJoin,
    setAgendaTarget,
    setAgendaModalOpen,
    onViewHomework,
    onViewReport,
}: {
    cls: ClassItem;
    status: string;
    now: Date;
    onJoin: (id: string, title?: string) => void;
    setAgendaTarget: ListViewProps["setAgendaTarget"];
    setAgendaModalOpen: ListViewProps["setAgendaModalOpen"];
    onViewHomework?: ListViewProps["onViewHomework"];
    onViewReport?: ListViewProps["onViewReport"];
}) {
    const startTime = new Date(cls.scheduledFor);
    const isCurrent = status === "CURRENT";
    const isCompleted = status === "COMPLETED";
    const isExpired = status === "EXPIRED";
    const countdown = !isCurrent && !isCompleted && !isExpired ? countdownLabel(startTime, now) : null;

    return (
        <div
            id={`class-${cls.classId || cls.id}`}
            className="relative bg-white dark:bg-[#0B1121] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
        >
            <div className="absolute top-5 right-5 flex items-center gap-2">
                {countdown && (
                    <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400">{countdown}</span>
                )}
                <span
                    className={`px-2.5 py-1 text-[10px] uppercase font-bold tracking-wider rounded-md ${
                        isCompleted
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : isCurrent
                              ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                              : isExpired
                                ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                >
                    {isCurrent ? "LIVE" : status === "SCHEDULED" ? "UPCOMING" : status}
                </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-6 pr-24 sm:pr-28">
                <div
                    className={`w-16 h-16 shrink-0 rounded-2xl flex flex-col items-center justify-center font-bold ${
                        isCurrent
                            ? "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400 border-2 border-sky-200 dark:border-sky-800 shadow-inner"
                            : "bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border border-slate-100 dark:border-slate-800"
                    }`}
                >
                    <span className="text-[11px] uppercase tracking-wide">
                        {startTime.toLocaleString("en-US", { month: "short" })}
                    </span>
                    <span className="text-2xl leading-none mt-0.5">{startTime.getDate()}</span>
                </div>

                <div className="flex-1">
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-tight mb-1.5">
                        {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-4 text-sm text-slate-500 dark:text-slate-400 font-medium">
                        <span className="flex items-center gap-1.5">
                            <Clock className="w-4 h-4" />{" "}
                            {cls.startTime ||
                                startTime.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="flex items-center gap-1.5">
                            <Video className="w-4 h-4" /> {cls.duration} mins
                        </span>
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
                        <p className="text-sm italic text-slate-400 dark:text-slate-500">No agenda set.</p>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:self-end mt-3 sm:mt-0">
                    {cls.courseId && cls.timetableId && (
                        <button
                            onClick={() => {
                                setAgendaTarget({
                                    classId: cls.id,
                                    courseId: cls.courseId!,
                                    timetableId: cls.timetableId!,
                                    agenda: cls.agenda || "",
                                });
                                setAgendaModalOpen(true);
                            }}
                            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm transition-colors flex items-center gap-2"
                        >
                            <FileText className="w-3.5 h-3.5" />
                            Set Agenda
                        </button>
                    )}
                    <button
                        onClick={() => onViewHomework?.(cls.classId || cls.id)}
                        className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm transition-colors flex items-center gap-2"
                    >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Homework
                    </button>
                    {isCurrent && (
                        <button
                            onClick={() => onJoin(cls.classId || cls.id, cls.title)}
                            className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg shadow-md shadow-sky-500/20 transition-all flex items-center gap-2 active:scale-95"
                        >
                            <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                            Join Session
                        </button>
                    )}
                    {!isCurrent && !isCompleted && !isExpired && (
                        <button
                            disabled
                            className="px-5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold rounded-lg cursor-not-allowed border border-slate-200 dark:border-slate-700/50"
                        >
                            Scheduled
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

function PastClassActions({
    cls,
    setAgendaTarget,
    setAgendaModalOpen,
    onViewHomework,
}: {
    cls: ClassItem;
    setAgendaTarget: SetAgendaTarget;
    setAgendaModalOpen: (open: boolean) => void;
    onViewHomework?: (classId: string) => void;
}) {
    return (
        <>
            {cls.courseId && cls.timetableId && (
                <button
                    onClick={() => {
                        setAgendaTarget({
                            classId: cls.id,
                            courseId: cls.courseId!,
                            timetableId: cls.timetableId!,
                            agenda: cls.agenda || "",
                        });
                        setAgendaModalOpen(true);
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5"
                >
                    <FileText className="w-3.5 h-3.5" />
                    Notes
                </button>
            )}
            <button
                onClick={() => onViewHomework?.(cls.classId || cls.id)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5"
            >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Homework
            </button>
        </>
    );
}

export function ListView({
    classes,
    getStatus,
    statusFilter,
    onJoin,
    setAgendaTarget,
    setAgendaModalOpen,
    onViewHomework,
    onViewReport,
}: ListViewProps) {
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
                            key={cls.timetableId || cls.id}
                            cls={cls}
                            status={getStatus(cls)}
                            now={now}
                            onJoin={onJoin}
                            setAgendaTarget={setAgendaTarget}
                            setAgendaModalOpen={setAgendaModalOpen}
                            onViewHomework={onViewHomework}
                            onViewReport={onViewReport}
                        />
                    ))}
                </div>
            ),
        };
    });

    return (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="w-[85%] mx-auto space-y-10">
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
                                        key={cls.timetableId || cls.id}
                                        id={`class-${cls.classId || cls.id}`}
                                        className="flex items-center justify-between gap-4 px-5 py-3.5"
                                    >
                                        <div className="flex items-center gap-4 min-w-0 flex-1">
                                            <span className="text-xs text-slate-400 dark:text-slate-500 w-16 shrink-0">
                                                {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                            </span>
                                            <p
                                                className={`text-sm font-semibold truncate ${isCompleted ? "line-through text-slate-400 dark:text-slate-600" : "text-slate-700 dark:text-slate-300"}`}
                                            >
                                                {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <PastClassActions
                                                cls={cls}
                                                setAgendaTarget={setAgendaTarget}
                                                setAgendaModalOpen={setAgendaModalOpen}
                                                onViewHomework={onViewHomework}
                                            />
                                            {isCompleted && onViewReport && (
                                                <button
                                                    onClick={() => onViewReport(cls.classId || cls.id, cls.title)}
                                                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5"
                                                >
                                                    <UserCheck className="w-3.5 h-3.5" />
                                                    Report
                                                </button>
                                            )}
                                            {isCompleted ? (
                                                <Link
                                                    href={`/recordings/${cls.classId || cls.id}`}
                                                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:text-sky-700 flex items-center gap-1.5"
                                                >
                                                    <Video className="w-3.5 h-3.5" />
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
        </div>
    );
}
