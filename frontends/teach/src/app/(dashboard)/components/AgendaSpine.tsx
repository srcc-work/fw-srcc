"use client";
import { classPlace } from "@/lib/format";
import Link from "next/link";
import type { ClassItem } from "@/modules/teacher/TeacherContext";

export interface AgendaEntry {
    item: ClassItem;
    status: string;
}

interface AgendaSpineProps {
    entries: AgendaEntry[];
    onJoin: (id: string, title?: string) => void;
    now: number;
}

function dayKey(d: Date) {
    return d.toDateString();
}

function dayLabel(d: Date, now: number) {
    const today = new Date(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(today.getDate() + 1);
    if (dayKey(d) === dayKey(today)) return "Today";
    if (dayKey(d) === dayKey(tomorrow)) return "Tomorrow";
    return d.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "short" });
}

/** Vertical time spine: a time gutter, a node per session on a hairline
 * axis, then the session detail. Grouped by day. */
export function AgendaSpine({ entries, onJoin, now }: AgendaSpineProps) {
    if (entries.length === 0) {
        return (
            <p className="py-10 text-sm text-slate-500 dark:text-slate-400">
                No sessions ahead. New classes appear here as soon as they are scheduled.
            </p>
        );
    }

    const groups: { key: string; label: string; rows: AgendaEntry[] }[] = [];
    for (const e of entries) {
        const d = new Date(e.item.scheduledFor);
        const key = dayKey(d);
        const last = groups[groups.length - 1];
        if (last && last.key === key) last.rows.push(e);
        else groups.push({ key, label: dayLabel(d, now), rows: [e] });
    }

    return (
        <ol className="space-y-7">
            {groups.map((g) => (
                <li key={g.key}>
                    <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3">{g.label}</p>
                    <ul className="relative">
                        <span aria-hidden className="absolute top-2 bottom-2 left-[4.25rem] w-px bg-slate-200 dark:bg-slate-700" />
                        {g.rows.map(({ item, status }) => {
                            const isLive = status === "CURRENT";
                            const done = item.status === "COMPLETED";
                            const time =
                                item.startTime ||
                                new Date(item.scheduledFor).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                            return (
                                <li key={item.id} className="relative flex items-start gap-4 py-3">
                                    <span className="w-[4.5rem] shrink-0 whitespace-nowrap pt-0.5 text-right text-sm font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                        {time}
                                    </span>
                                    <span
                                        aria-hidden
                                        className={`relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                                            isLive
                                                ? "bg-[#F87B1B] ring-4 ring-white dark:ring-slate-950"
                                                : done
                                                  ? "bg-slate-300 dark:bg-slate-600 ring-4 ring-white dark:ring-slate-950"
                                                  : "bg-[#11224E] dark:bg-slate-300 ring-4 ring-white dark:ring-slate-950"
                                        }`}
                                    />
                                    <div className="min-w-0 flex-1 flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className={`text-sm font-semibold truncate ${done ? "text-slate-400" : "text-[#11224E] dark:text-white"}`}>
                                                {item.subject ? `${item.subject} - ${item.title}` : item.title}
                                            </p>
                                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                {Number(item.duration) || 60} min
                                                {isLive && <span className="ml-2 font-semibold text-red-600">Live now</span>}
                                                {done && <span className="ml-2">Completed</span>}
                                            </p>
                                        </div>
                                        {isLive ? (
                                            <button
                                                type="button"
                                                onClick={() => onJoin(item.classId || item.id, item.title)}
                                                className="shrink-0 rounded-lg bg-[#F87B1B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#E06A0F] active:scale-95 transition-all"
                                            >
                                                {classPlace(item) ? "Take attendance" : "Join room"}
                                            </button>
                                        ) : done ? (
                                            <Link
                                                href={`/recordings/${item.classId || item.id}`}
                                                className="shrink-0 text-xs font-semibold text-[#11224E] dark:text-slate-200 underline underline-offset-4 hover:text-[#F87B1B]"
                                            >
                                                Recording
                                            </Link>
                                        ) : null}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </li>
            ))}
        </ol>
    );
}
