import React from "react";
import Link from "next/link";
import { ClassItem } from "@/modules/student/StudentContext";
import { Video } from "@tailgrids/icons";

interface TodayViewProps {
    todayClasses: ClassItem[];
    allClasses: ClassItem[];
    now: Date;
    statusFilter: string;
    getStatus: (cls: ClassItem) => string;
    onJoin: (id: string) => void;
    onViewNotes?: (classId: string) => void;
    onViewHomework?: (classId: string) => void;
}

const clock = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** Today as one column of rows in time order, with a "now" rule inserted at
 * the point in the day the clock has reached. */
export function TodayView({ todayClasses, now, statusFilter, getStatus, onJoin, onViewNotes, onViewHomework }: TodayViewProps) {
    const visible = todayClasses
        .filter((cls) => {
            const status = getStatus(cls);
            return statusFilter === "ALL" || status === statusFilter || (statusFilter === "SCHEDULED" && status === "CURRENT");
        })
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());

    const done = visible.filter((c) => ["COMPLETED", "EXPIRED"].includes(getStatus(c))).length;
    const nowIndex = visible.findIndex((c) => new Date(c.scheduledFor).getTime() > now.getTime());
    const nowSlot = nowIndex === -1 ? visible.length : nowIndex;

    const nowRule = (
        <li key="now" aria-label="Current time" className="flex items-center gap-3 px-4 py-1.5">
            <span className="w-14 text-right text-xs font-bold tabular-nums text-[#F87B1B]">{clock(now)}</span>
            <span className="h-px flex-1 bg-[#F87B1B]" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#F87B1B]">Now</span>
        </li>
    );

    const rows: React.ReactNode[] = [];
    visible.forEach((cls, idx) => {
        if (idx === nowSlot) rows.push(nowRule);
        const status = getStatus(cls);
        const live = status === "CURRENT";
        const completed = status === "COMPLETED";
        const start = new Date(cls.scheduledFor);
        rows.push(
            <li key={cls.id} className="grid gap-2 px-4 py-4 md:grid-cols-[3.5rem_1fr_auto] md:items-center md:gap-4">
                <span className="text-sm font-semibold tabular-nums text-slate-500 md:text-right">
                    {cls.startTime || clock(start)}
                </span>
                <div className="min-w-0">
                    <p className={`text-sm font-semibold break-words ${status === "EXPIRED" ? "text-slate-400" : "text-slate-900 dark:text-white"}`}>
                        {cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                        {[`${Number(cls.duration) || 60} min`, cls.teacherName, completed ? "Completed" : status === "EXPIRED" ? "Expired" : null]
                            .filter(Boolean)
                            .join(" · ")}
                    </p>
                </div>
                <div className="flex items-center gap-4 md:justify-end">
                    <button type="button" onClick={() => onViewNotes?.(cls.classId || cls.id)} className="text-xs font-semibold text-slate-500 hover:text-[#11224E] dark:hover:text-white">
                        Notes
                    </button>
                    <button type="button" onClick={() => onViewHomework?.(cls.classId || cls.id)} className="text-xs font-semibold text-slate-500 hover:text-[#11224E] dark:hover:text-white">
                        Homework
                    </button>
                    {live && (
                        <button
                            type="button"
                            onClick={() => onJoin(cls.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F87B1B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#E06A0F] transition-colors"
                        >
                            <Video size={13} /> Join room
                        </button>
                    )}
                    {completed && (
                        <Link href={`/recordings/${cls.id}`} className="text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                            Recording
                        </Link>
                    )}
                </div>
            </li>,
        );
    });
    if (nowSlot === visible.length && visible.length > 0) rows.push(nowRule);

    return (
        <div className="flex-1 p-4 sm:p-6">
            <div className="mx-auto max-w-3xl">
                <header className="mb-4 flex items-baseline justify-between gap-3">
                    <h2 className="text-lg font-semibold text-[#11224E] dark:text-white">
                        {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                    </h2>
                    <p className="text-sm text-slate-500">
                        {visible.length === 0 ? "No classes" : `${done} of ${visible.length} done`}
                    </p>
                </header>
                {visible.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-14 text-center text-sm text-slate-500">
                        No classes today.
                    </p>
                ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                        {rows}
                    </ul>
                )}
            </div>
        </div>
    );
}
