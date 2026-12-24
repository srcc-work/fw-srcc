import { classPlace } from "@/lib/format";
import React from "react";
import Link from "next/link";
import { ClassItem } from "@/modules/student/StudentContext";
import { Video } from "@tailgrids/icons";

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

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function WeekStrip({ classes, now }: { classes: ClassItem[]; now: Date }) {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    start.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return { d, count: classes.filter((c) => sameDay(new Date(c.scheduledFor), d)).length };
    });
    const weekTotal = days.reduce((s, x) => s + x.count, 0);

    return (
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <ol className="grid flex-1 grid-cols-7 gap-1">
                {days.map(({ d, count }) => {
                    const today = sameDay(d, now);
                    return (
                        <li key={d.toDateString()} className="flex flex-col items-center gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                {d.toLocaleDateString("en-US", { weekday: "short" })}
                            </span>
                            <span
                                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                                    today ? "bg-[#11224E] text-white" : "text-slate-700 dark:text-slate-300"
                                }`}
                            >
                                {d.getDate()}
                            </span>
                            <span className="flex h-1.5 gap-0.5">
                                {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
                                    <span key={i} className="h-1.5 w-1.5 rounded-full bg-[#F87B1B]" />
                                ))}
                            </span>
                        </li>
                    );
                })}
            </ol>
            <p className="hidden sm:block shrink-0 text-xs text-slate-500 border-l border-slate-200 dark:border-slate-800 pl-4">
                {weekTotal} class{weekTotal === 1 ? "" : "es"}
                <br />
                this week
            </p>
        </div>
    );
}

function dayHeading(d: Date, now: Date) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (sameDay(d, now)) return "Today";
    if (sameDay(d, tomorrow)) return "Tomorrow";
    return d.toLocaleDateString("en-US", { weekday: "long" });
}

function LinkButton({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="text-xs font-semibold text-slate-500 hover:text-[#11224E] dark:hover:text-white transition-colors"
        >
            {children}
        </button>
    );
}

/** A day is a left date rail plus ruled session rows - no per-class cards. */
function AgendaDay({
    date,
    items,
    now,
    getStatus,
    onJoin,
    onViewNotes,
    onViewHomework,
}: {
    date: Date;
    items: ClassItem[];
    now: Date;
    getStatus: (c: ClassItem) => string;
    onJoin: (id: string) => void;
    onViewNotes?: (id: string) => void;
    onViewHomework?: (id: string) => void;
}) {
    const today = sameDay(date, now);
    return (
        <section className="grid gap-x-6 gap-y-2 sm:grid-cols-[6rem_1fr]">
            <div className="flex sm:flex-col items-baseline sm:items-start gap-2 sm:gap-0 sm:pt-3">
                <span className={`text-3xl font-bold tabular-nums leading-none ${today ? "text-[#F87B1B]" : "text-[#11224E] dark:text-white"}`}>
                    {date.getDate()}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:mt-1">
                    {dayHeading(date, now)}
                </span>
                <span className="text-xs text-slate-400 sm:hidden">
                    {date.toLocaleDateString("en-US", { month: "short" })}
                </span>
            </div>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {items.map((cls) => {
                    const live = getStatus(cls) === "CURRENT";
                    const start = new Date(cls.scheduledFor);
                    return (
                        <li
                            key={cls.id}
                            id={`class-${cls.classId || cls.id}`}
                            className="grid gap-3 px-4 py-3.5 md:grid-cols-[4.5rem_1fr_auto] md:items-center"
                        >
                            <span className="text-sm font-semibold tabular-nums text-slate-500">
                                {cls.startTime || start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}
                            </span>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 break-words">
                                    {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                                    {live && (
                                        <span className="ml-2 rounded bg-red-600 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-white">
                                            Live
                                        </span>
                                    )}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500 truncate">
                                    {[`${cls.duration} min`, classPlace(cls), cls.teacherName, cls.agenda].filter(Boolean).join(" · ")}
                                </p>
                            </div>
                            <div className="flex items-center gap-4 md:justify-end">
                                <LinkButton onClick={() => onViewNotes?.(cls.classId || cls.id)}>Notes</LinkButton>
                                <LinkButton onClick={() => onViewHomework?.(cls.classId || cls.id)}>Homework</LinkButton>
                                {live && !classPlace(cls) && (
                                    <button
                                        type="button"
                                        onClick={() => onJoin(cls.id)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#F87B1B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#E06A0F] transition-colors"
                                    >
                                        <Video size={13} /> Join room
                                    </button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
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

    return (
        <div className="flex-1 space-y-8 p-4 sm:p-6">
            <WeekStrip classes={classes} now={now} />

            {dayGroups.size > 0 ? (
                <div className="space-y-8">
                    {Array.from(dayGroups.values()).map(({ date, items }) => (
                        <AgendaDay
                            key={date.toDateString()}
                            date={date}
                            items={items}
                            now={now}
                            getStatus={getStatus}
                            onJoin={onJoin}
                            onViewNotes={onViewNotes}
                            onViewHomework={onViewHomework}
                        />
                    ))}
                </div>
            ) : (
                upcoming.length === 0 &&
                past.length === 0 && (
                    <p className="py-16 text-center text-sm text-slate-500">No classes scheduled.</p>
                )
            )}

            {past.length > 0 && (
                <section>
                    <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">
                        Past classes <span className="ml-1 font-normal text-slate-400">{past.length}</span>
                    </h2>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        {past.map((cls) => {
                            const completed = getStatus(cls) === "COMPLETED";
                            const d = new Date(cls.scheduledFor);
                            return (
                                <li
                                    key={cls.id}
                                    id={`class-${cls.classId || cls.id}`}
                                    className="grid gap-2 px-4 py-3 md:grid-cols-[5rem_1fr_auto] md:items-center"
                                >
                                    <span className="text-xs tabular-nums text-slate-400">
                                        {d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                    </span>
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                                            {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                                        </p>
                                        {cls.teacherName && <p className="text-xs text-slate-400 truncate">{cls.teacherName}</p>}
                                    </div>
                                    <div className="flex items-center gap-4 md:justify-end">
                                        <LinkButton onClick={() => onViewNotes?.(cls.classId || cls.id)}>Notes</LinkButton>
                                        <LinkButton onClick={() => onViewHomework?.(cls.classId || cls.id)}>Homework</LinkButton>
                                        {completed && onViewAttendance && (
                                            <LinkButton onClick={() => onViewAttendance(cls.id)}>Attendance</LinkButton>
                                        )}
                                        {completed ? (
                                            <Link
                                                href={`/recordings/${cls.id}`}
                                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]"
                                            >
                                                <Video size={13} /> Recording
                                            </Link>
                                        ) : (
                                            <span className="text-xs text-slate-400">Expired</span>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
        </div>
    );
}
