"use client";
import { classPlace } from "@/lib/format";
import Link from "next/link";
import { Download1 } from "@tailgrids/icons";
import type { ClassItem } from "@/modules/teacher/TeacherContext";

interface NextClassHeroProps {
    firstName: string;
    dateLabel: string;
    /** The class that is live now, or the soonest scheduled one. */
    focus: ClassItem | null;
    isLive: boolean;
    now: number;
    onJoin: (id: string, title?: string) => void;
    onExport: () => void;
    exportDisabled: boolean;
}

function greeting(hour: number) {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

function untilLabel(start: Date, now: number) {
    const mins = Math.round((start.getTime() - now) / 60000);
    if (mins <= 0) return "Starting now";
    if (mins < 60) return `Starts in ${mins} min`;
    if (mins < 60 * 24) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m ? `Starts in ${h}h ${m}m` : `Starts in ${h}h`;
    }
    return start.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "short" });
}

/** Single focused region: the one class that matters right now. Everything
 * else on the page is secondary to this. Solid navy, no gradient. */
export function NextClassHero({ firstName, dateLabel, focus, isLive, now, onJoin, onExport, exportDisabled }: NextClassHeroProps) {
    const start = focus ? new Date(focus.scheduledFor) : null;
    const timeLabel = start
        ? focus?.startTime || start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : null;
    const duration = focus ? Number(focus.duration) || 60 : 0;

    return (
        <section className="rounded-2xl bg-[#11224E] text-white overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 sm:px-8 pt-5">
                <p className="text-sm text-white/70 min-w-0 truncate">
                    <span className="text-white font-semibold">
                        {greeting(new Date(now).getHours())}, {firstName}
                    </span>
                    <span className="mx-2 text-white/40" aria-hidden>
                        /
                    </span>
                    {dateLabel}
                </p>
                <button
                    type="button"
                    onClick={onExport}
                    disabled={exportDisabled}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-white/25 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                    <Download1 size={14} />
                    <span className="hidden sm:inline">Export report</span>
                    <span className="sm:hidden">Export</span>
                </button>
            </div>

            {focus && start ? (
                <div className="grid gap-6 px-5 sm:px-8 pt-6 pb-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-widest text-white/60 flex items-center gap-2">
                            {isLive ? (
                                <span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white">LIVE</span>
                            ) : (
                                "Up next"
                            )}
                            <span>{isLive ? "In session" : untilLabel(start, now)}</span>
                        </p>
                        <h2 className="mt-3 text-2xl sm:text-4xl font-bold leading-tight break-words">
                            {focus.subject ? focus.subject : focus.title}
                        </h2>
                        {focus.subject && <p className="mt-1 text-base text-white/80 break-words">{focus.title}</p>}
                        {focus.agenda && <p className="mt-3 max-w-2xl text-sm text-white/60 line-clamp-2">{focus.agenda}</p>}
                    </div>

                    <div className="flex items-end gap-6 md:flex-col md:items-end md:gap-4">
                        <div className="md:text-right">
                            <p className="text-3xl font-bold tabular-nums leading-none">{timeLabel}</p>
                            <p className="mt-1.5 text-xs text-white/60">{duration} min session{classPlace(focus) ? `, ${classPlace(focus)}` : ""}</p>
                        </div>
                        {isLive ? (
                            <button
                                type="button"
                                onClick={() => onJoin(focus.classId || focus.id, focus.title)}
                                className="ml-auto md:ml-0 rounded-lg bg-[#F87B1B] px-6 py-3 text-sm font-semibold text-white hover:bg-[#E06A0F] active:scale-95 transition-all"
                            >
                                {classPlace(focus) ? "Take attendance" : "Join room"}
                            </button>
                        ) : (
                            <Link
                                href="/schedule"
                                className="ml-auto md:ml-0 rounded-lg border border-white/25 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                            >
                                Open schedule
                            </Link>
                        )}
                    </div>
                </div>
            ) : (
                <div className="px-5 sm:px-8 pt-6 pb-7">
                    <h2 className="text-2xl sm:text-3xl font-bold">Nothing queued</h2>
                    <p className="mt-1.5 text-sm text-white/70">No live or upcoming sessions on your calendar.</p>
                    <Link
                        href="/schedule"
                        className="mt-5 inline-flex rounded-lg bg-[#F87B1B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E06A0F] transition-colors"
                    >
                        Open schedule
                    </Link>
                </div>
            )}
        </section>
    );
}
