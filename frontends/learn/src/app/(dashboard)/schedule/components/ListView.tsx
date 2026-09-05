import React from "react";
import { ClassItem } from "@/modules/student/StudentContext";
import {
    IconCalendar as CalendarDays,
    IconClock as Clock,
    IconVideo as Video,
    IconUser as User,
    IconUserCheck,
} from "@tabler/icons-react";
import { Button, Text, Group } from "@mantine/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
                    className={`px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md ${
                        isCompleted
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : isCurrent
                              ? "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400"
                              : isExpired
                                ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                >
                    {status}
                </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-6 pr-20 sm:pr-24">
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
                        radius="md"
                        onClick={() => onViewNotes?.(cls.classId || cls.id)}
                    >
                        Notes
                    </Button>
                    <Button
                        variant="default"
                        size="sm"
                        radius="md"
                        onClick={() => onViewHomework?.(cls.classId || cls.id)}
                    >
                        Homework
                    </Button>
                    {isCurrent && (
                        <Button
                            onClick={() => onJoin(cls.id)}
                            variant="filled"
                            color="ocean"
                            size="sm"
                            radius="md"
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="w-full sm:w-[85%] max-w-4xl mx-auto space-y-10">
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
                        <Text
                            size="xs"
                            fw={700}
                            c="dimmed"
                            tt="uppercase"
                            ta="center"
                            mb="md"
                            style={{ letterSpacing: "0.08em" }}
                        >
                            Past Classes
                        </Text>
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
                                        <Group gap="md" wrap="nowrap" style={{ minWidth: 0, flex: 1, width: "100%" }}>
                                            <Text size="xs" c="dimmed" w={70} style={{ flexShrink: 0 }}>
                                                {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                            </Text>
                                            <div style={{ minWidth: 0 }}>
                                                <Text size="sm" fw={600} lineClamp={1}>
                                                    {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                                                </Text>
                                                {cls.teacherName && (
                                                    <Text size="xs" c="dimmed" lineClamp={1}>
                                                        {cls.teacherName}
                                                    </Text>
                                                )}
                                            </div>
                                        </Group>
                                        <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
                                            <Button
                                                onClick={() => onViewNotes?.(cls.classId || cls.id)}
                                                variant="subtle"
                                                color="dark"
                                                size="xs"
                                            >
                                                Notes
                                            </Button>
                                            <Button
                                                onClick={() => onViewHomework?.(cls.classId || cls.id)}
                                                variant="subtle"
                                                color="dark"
                                                size="xs"
                                            >
                                                Homework
                                            </Button>
                                            {isCompleted && onViewAttendance && (
                                                <Button
                                                    onClick={() => onViewAttendance(cls.id)}
                                                    variant="subtle"
                                                    color="ocean"
                                                    size="xs"
                                                    leftSection={<IconUserCheck size={13} />}
                                                >
                                                    Attendance
                                                </Button>
                                            )}
                                            {isCompleted ? (
                                                <Button
                                                    component={Link}
                                                    href={`/recordings/${cls.id}`}
                                                    variant="subtle"
                                                    color="dark"
                                                    size="xs"
                                                    leftSection={<Video size={13} />}
                                                >
                                                    View Recording
                                                </Button>
                                            ) : (
                                                <Text size="xs" c="dimmed" fs="italic">
                                                    Expired
                                                </Text>
                                            )}
                                        </Group>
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
