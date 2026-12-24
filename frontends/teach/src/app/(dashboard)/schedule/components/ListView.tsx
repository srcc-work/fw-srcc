import { classPlace } from "@/lib/format";
import React from "react";
import { ClassItem } from "@/modules/teacher/TeacherContext";
import { Calendar as CalendarDays } from "@tailgrids/icons";
import Link from "next/link";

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

function countdown(target: Date, now: Date) {
    const mins = Math.round((target.getTime() - now.getTime()) / 60000);
    if (mins <= 0) return null;
    if (mins < 60) return `in ${mins}m`;
    if (mins < 60 * 24) return `in ${Math.floor(mins / 60)}h ${mins % 60}m`;
    return null;
}

function dayLabel(d: Date, now: Date) {
    const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(d) - start(now)) / 86_400_000);
    const dateStr = d.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
    if (diff === 0) return { head: "Today", sub: dateStr };
    if (diff === 1) return { head: "Tomorrow", sub: dateStr };
    return { head: d.toLocaleDateString("en-IN", { weekday: "long" }), sub: dateStr };
}

const linkBtn =
    "text-xs font-semibold text-slate-500 hover:text-[#11224E] dark:hover:text-white transition-colors";

function WeekGlance({ classes, upcoming, now }: { classes: ClassItem[]; upcoming: ClassItem[]; now: Date }) {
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
    const batchCount = new Set(weekClasses.map((c) => c.batchId || c.courseId || c.subject || "")).size;
    const todayCount = classes.filter((c) => new Date(c.scheduledFor).toDateString() === now.toDateString()).length;

    const days = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(startOfWeek);
        d.setDate(startOfWeek.getDate() + i);
        const count = weekClasses.filter((c) => new Date(c.scheduledFor).toDateString() === d.toDateString()).length;
        return { d, count, isToday: d.toDateString() === now.toDateString() };
    });
    const max = Math.max(1, ...days.map((x) => x.count));

    return (
        <aside className="lg:sticky lg:top-4 space-y-6">
            <section aria-label="Week load">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-200 dark:border-slate-800">This week</h3>
                <div className="mt-4 flex h-16 items-end gap-1.5">
                    {days.map(({ d, count, isToday }) => (
                        <div key={d.toDateString()} className="flex flex-1 flex-col items-center gap-1.5">
                            <div className="flex h-10 w-full items-end">
                                <div
                                    className={`w-full rounded-sm ${isToday ? "bg-[#F87B1B]" : count > 0 ? "bg-[#11224E]" : "bg-slate-200 dark:bg-slate-700"}`}
                                    style={{ height: `${count === 0 ? 8 : 20 + (count / max) * 80}%` }}
                                />
                            </div>
                            <span className="text-[10px] font-semibold text-slate-400">{d.toLocaleDateString("en-IN", { weekday: "narrow" })}</span>
                        </div>
                    ))}
                </div>
                <dl className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {[
                        ["Classes today", todayCount],
                        ["Batches", batchCount],
                        ["Hours scheduled", `${(totalMinutes / 60).toFixed(1)}h`],
                    ].map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between py-2">
                            <dt className="text-slate-500">{k}</dt>
                            <dd className="font-bold tabular-nums text-slate-900 dark:text-white">{v}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section aria-label="Next up">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pb-2 border-b border-slate-200 dark:border-slate-800">Next up</h3>
                {upcoming.length === 0 ? (
                    <p className="pt-3 text-sm text-slate-400">Nothing else scheduled.</p>
                ) : (
                    <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                        {upcoming.slice(0, 3).map((cls) => {
                            const start = new Date(cls.scheduledFor);
                            return (
                                <li key={cls.id} className="flex items-baseline justify-between gap-3 py-2.5">
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-200">{cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}</span>
                                        <span className="text-xs text-slate-500">{start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                    </span>
                                    {countdown(start, now) && <span className="shrink-0 text-[11px] font-bold text-[#F87B1B]">{countdown(start, now)}</span>}
                                </li>
                            );
                        })}
                    </ol>
                )}
            </section>
        </aside>
    );
}

function SessionRow({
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
    onJoin: ListViewProps["onJoin"];
    setAgendaTarget: SetAgendaTarget;
    setAgendaModalOpen: (open: boolean) => void;
    onViewHomework?: ListViewProps["onViewHomework"];
    onViewReport?: ListViewProps["onViewReport"];
}) {
    const start = new Date(cls.scheduledFor);
    const live = status === "CURRENT";
    const done = status === "COMPLETED";
    const expired = status === "EXPIRED";
    const cd = !live && !done && !expired ? countdown(start, now) : null;
    const id = cls.classId || cls.id;
    const pill = live ? "bg-[#F87B1B]" : done ? "bg-emerald-600" : expired ? "bg-slate-500" : "bg-[#11224E]";
    const label = live ? "Live" : done ? "Done" : expired ? "Missed" : "Upcoming";

    return (
        <li id={`class-${id}`} className="px-4 sm:px-5 py-4">
            <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
                <div className="w-[4.5rem] shrink-0 whitespace-nowrap">
                    <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {cls.startTime || start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    <p className="text-xs text-slate-500">{cls.duration} min</p>
                    {classPlace(cls) && <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{classPlace(cls)}</p>}
                </div>
                <div className="min-w-0 flex-1 basis-56">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}</p>
                    <p className={`mt-1 text-sm ${cls.agenda ? "text-slate-600 dark:text-slate-400" : "italic text-slate-400"}`}>{cls.agenda || "No agenda set."}</p>
                </div>
                <div className="flex items-center gap-2 ml-auto shrink-0">
                    {cd && <span className="text-[11px] font-bold text-[#F87B1B]">{cd}</span>}
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${pill}`}>{label}</span>
                    {live && (
                        <button type="button" onClick={() => onJoin(id, cls.title)} className="rounded-lg bg-[#F87B1B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#E06A0F] transition-colors">
                            {classPlace(cls) ? "Take attendance" : "Join room"}
                        </button>
                    )}
                </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 sm:pl-[92px]">
                {cls.courseId && cls.timetableId && (
                    <button
                        type="button"
                        className={linkBtn}
                        onClick={() => {
                            setAgendaTarget({ classId: cls.id, courseId: cls.courseId!, timetableId: cls.timetableId!, agenda: cls.agenda || "" });
                            setAgendaModalOpen(true);
                        }}
                    >
                        {done || expired ? "Notes" : "Set agenda"}
                    </button>
                )}
                <button type="button" className={linkBtn} onClick={() => onViewHomework?.(id)}>Homework</button>
                {done && onViewReport && (
                    <button type="button" className={linkBtn} onClick={() => onViewReport(id, cls.title)}>Report</button>
                )}
                {done && !classPlace(cls) && (
                    <Link href={`/recordings/${id}`} className="text-xs font-semibold text-[#11224E] dark:text-white hover:text-[#F87B1B]">
                        Recording
                    </Link>
                )}
            </div>
        </li>
    );
}

export function ListView({ classes, getStatus, statusFilter, onJoin, setAgendaTarget, setAgendaModalOpen, onViewHomework, onViewReport }: ListViewProps) {
    const now = new Date();

    const matchesFilter = (status: string) =>
        statusFilter === "ALL" || status === statusFilter || (statusFilter === "SCHEDULED" && status === "CURRENT");

    const upcoming = classes
        .filter((c) => {
            const s = getStatus(c);
            return (s === "CURRENT" || s === "SCHEDULED") && matchesFilter(s);
        })
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());

    const past = classes
        .filter((c) => {
            const s = getStatus(c);
            return (s === "COMPLETED" || s === "EXPIRED") && matchesFilter(s);
        })
        .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime());

    const dayGroups = new Map<string, { date: Date; items: ClassItem[] }>();
    upcoming.forEach((c) => {
        const d = new Date(c.scheduledFor);
        const key = d.toDateString();
        if (!dayGroups.has(key)) dayGroups.set(key, { date: d, items: [] });
        dayGroups.get(key)!.items.push(c);
    });

    const rowProps = { now, onJoin, setAgendaTarget, setAgendaModalOpen, onViewHomework, onViewReport };

    return (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-8 items-start">
                <div className="min-w-0 space-y-8">
                    {Array.from(dayGroups.values()).map(({ date, items }) => {
                        const l = dayLabel(date, now);
                        return (
                            <section key={date.toDateString()} aria-label={l.head}>
                                <h2 className="flex items-baseline gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                                    <span className="text-base font-bold text-slate-900 dark:text-white">{l.head}</span>
                                    <span className="text-xs text-slate-500">{l.sub}</span>
                                </h2>
                                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {items.map((cls) => (
                                        <SessionRow key={cls.timetableId || cls.id} cls={cls} status={getStatus(cls)} {...rowProps} />
                                    ))}
                                </ul>
                            </section>
                        );
                    })}

                    {upcoming.length === 0 && past.length === 0 && (
                        <div className="py-20 flex flex-col items-center justify-center text-slate-500">
                            <CalendarDays size={48} className="mb-4 opacity-20" />
                            <p>No classes scheduled.</p>
                        </div>
                    )}

                    {past.length > 0 && (
                        <section aria-label="Past classes">
                            <h2 className="pb-2 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">Past classes</h2>
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {past.map((cls) => (
                                    <SessionRow key={cls.timetableId || cls.id} cls={cls} status={getStatus(cls)} {...rowProps} />
                                ))}
                            </ul>
                        </section>
                    )}
                </div>

                <WeekGlance classes={classes} upcoming={upcoming} now={now} />
            </div>
        </div>
    );
}
