"use client";
import { classPlace } from "@/lib/format";
import { Video } from "@tailgrids/icons";
import type { ClassItem } from "@/modules/student/StudentContext";

interface FocusClassProps {
    item: ClassItem | null;
    isLive: boolean;
    now: number;
    onJoin: (classId: string) => void;
    onOpenTeacher: (teacherId: string) => void;
}

function formatClock(iso: string) {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function untilLabel(iso: string, now: number) {
    const mins = Math.round((new Date(iso).getTime() - now) / 60000);
    if (mins <= 0) return "Starting now";
    if (mins < 60) return `Starts in ${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `Starts in ${h}h${m ? ` ${m}m` : ""}`;
}

/** The single next-up class, given the whole top of the page: giant time on the
 * left, everything else stacked to its right. Join sits at the far end. */
export function FocusClass({ item, isLive, now, onJoin, onOpenTeacher }: FocusClassProps) {
    if (!item) {
        return (
            <section className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-8">
                <p className="text-sm font-semibold text-[#11224E] dark:text-white">Nothing else scheduled today</p>
                <p className="mt-1 text-sm text-slate-500">Your next classes are on the schedule page.</p>
            </section>
        );
    }

    const startClock = (item as any).startTime || formatClock(item.scheduledFor);
    const teacherId = (item as any).teacherId as string | undefined;

    return (
        <section className="flex flex-col sm:flex-row rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="sm:w-44 shrink-0 flex sm:flex-col items-baseline sm:items-start justify-between sm:justify-center gap-2 px-6 py-5 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800">
                <span className="text-4xl sm:text-5xl font-bold tracking-tight tabular-nums text-[#11224E] dark:text-white leading-none">
                    {startClock}
                </span>
                {isLive ? (
                    <span className="inline-flex items-center rounded bg-red-600 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                        Live now
                    </span>
                ) : (
                    <span className="text-xs font-medium text-slate-500">{untilLabel(item.scheduledFor, now)}</span>
                )}
            </div>

            <div className="flex-1 min-w-0 px-6 py-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                    {item.subject && (
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#F87B1B]">{item.subject}</p>
                    )}
                    <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white line-clamp-2 break-words">
                        {item.title}
                    </h2>
                    {item.teacherName && (
                        <button
                            type="button"
                            disabled={!teacherId}
                            onClick={() => teacherId && onOpenTeacher(teacherId)}
                            className="mt-1 text-sm text-slate-500 hover:text-[#11224E] dark:hover:text-white transition-colors disabled:hover:text-slate-500"
                        >
                            with {item.teacherName}
                        </button>
                    )}
                </div>

                {classPlace(item) ? (
                    <p className="text-lg font-bold text-[#11224E] dark:text-white">{classPlace(item)}</p>
                ) : isLive ? (
                    <button
                        type="button"
                        onClick={() => onJoin(item.classId || item.id)}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F87B1B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E06A0F] whitespace-nowrap"
                    >
                        <Video size={16} /> Join room
                    </button>
                ) : (
                    <span className="text-xs text-slate-500 lg:text-right">Room opens 15 min before start</span>
                )}
            </div>
        </section>
    );
}
