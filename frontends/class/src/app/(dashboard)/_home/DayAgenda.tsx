"use client";
import { classPlace } from "@/lib/format";
import Link from "next/link";
import type { ClassItem } from "@/modules/student/StudentContext";

interface DayAgendaProps {
    items: ClassItem[];
    onJoin: (classId: string) => void;
    isLive: (item: ClassItem) => boolean;
}

/** Later-today classes on a vertical time spine: clock in a fixed gutter, a
 * hairline running through node dots, class detail hanging off the right. */
export function DayAgenda({ items, onJoin, isLive }: DayAgendaProps) {
    return (
        <section>
            <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">
                    Later today
                </h2>
                <Link href="/schedule" className="text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                    Full schedule
                </Link>
            </div>

            {items.length === 0 ? (
                <p className="text-sm text-slate-500">No further classes today.</p>
            ) : (
                <ol className="relative">
                    <span aria-hidden className="absolute left-[4.8rem] top-2 bottom-2 w-px bg-slate-200 dark:bg-slate-800" />
                    {items.map((item) => {
                        const live = isLive(item);
                        const clock =
                            (item as any).startTime ||
                            new Date(item.scheduledFor).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                            });
                        return (
                            <li key={item.id} className="relative flex items-start gap-4 py-3">
                                <span className="w-14 shrink-0 text-right text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                    {clock}
                                </span>
                                <span
                                    aria-hidden
                                    className={`relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border-2 bg-white dark:bg-slate-950 ${
                                        live ? "border-[#F87B1B] bg-[#F87B1B]" : "border-[#11224E] dark:border-slate-500"
                                    }`}
                                />
                                <div className="min-w-0 flex-1 flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-2 break-words">
                                            {item.title}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                                            {[item.subject, classPlace(item), item.teacherName].filter(Boolean).join(" · ")}
                                        </p>
                                    </div>
                                    {live && !classPlace(item) && (
                                        <button
                                            type="button"
                                            onClick={() => onJoin(item.classId || item.id)}
                                            className="shrink-0 rounded-lg bg-[#F87B1B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E06A0F] transition-colors"
                                        >
                                            Join room
                                        </button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
