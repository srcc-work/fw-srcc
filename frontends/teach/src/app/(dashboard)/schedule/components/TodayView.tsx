import React from "react";
import { ClassItem } from "@/modules/teacher/TeacherContext";
import { useRouter } from "next/navigation";

interface TodayViewProps {
    todayClasses: ClassItem[];
    allClasses: ClassItem[];
    now: Date;
    statusFilter: string;
    getStatus: (cls: ClassItem) => string;
    onJoin: (id: string, title?: string) => void;
}

const STATE: Record<string, { label: string; pill: string }> = {
    CURRENT: { label: "Live", pill: "bg-[#F87B1B]" },
    COMPLETED: { label: "Done", pill: "bg-emerald-600" },
    EXPIRED: { label: "Missed", pill: "bg-slate-500" },
    SCHEDULED: { label: "Upcoming", pill: "bg-[#11224E]" },
};

/** Today as a vertical time spine: only real sessions (no empty 24h grid),
 * a "now" marker inserted where the clock falls, live session gets the join action. */
export function TodayView({ todayClasses, now, statusFilter, getStatus, onJoin }: TodayViewProps) {
    const router = useRouter();

    const rows = todayClasses
        .map((cls) => ({ cls, status: getStatus(cls), at: new Date(cls.scheduledFor) }))
        .filter((r) => statusFilter === "ALL" || r.status === statusFilter || (statusFilter === "SCHEDULED" && r.status === "CURRENT"))
        .sort((a, b) => a.at.getTime() - b.at.getTime());

    const nowIdx = rows.findIndex((r) => r.at.getTime() > now.getTime());
    const nowMarker = (
        <li key="now" aria-label="Current time" className="flex items-center gap-3 py-1">
            <span className="w-16 shrink-0 text-right text-[11px] font-bold tabular-nums text-red-600">
                {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" />
            <span className="h-px flex-1 bg-red-600" />
        </li>
    );

    if (rows.length === 0) {
        return (
            <div className="flex-1 flex items-center justify-center p-10">
                <p className="text-sm text-slate-500">No classes today.</p>
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <ol className="mx-auto max-w-[720px] flex flex-col gap-3">
                {rows.flatMap((r, i) => {
                    const s = STATE[r.status] ?? STATE.SCHEDULED;
                    const duration = Number(r.cls.duration) || 60;
                    const live = r.status === "CURRENT";
                    const done = r.status === "COMPLETED";
                    const item = (
                        <li key={r.cls.id} className="flex items-stretch gap-3">
                            <span className="w-16 shrink-0 pt-3.5 text-right text-xs font-semibold tabular-nums text-slate-500">
                                {r.cls.startTime || r.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                            <span className="relative flex w-2.5 shrink-0 justify-center">
                                <span className="absolute inset-y-0 w-px bg-slate-200 dark:bg-slate-800" />
                                <span className={`relative mt-4 h-2.5 w-2.5 rounded-full ${live ? "bg-[#F87B1B]" : done ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-600"}`} />
                            </span>
                            <div className={`min-w-0 flex-1 rounded-xl border px-4 py-3 ${live ? "border-[#F87B1B]" : "border-slate-200 dark:border-slate-800"} bg-white dark:bg-slate-900 ${r.status === "EXPIRED" ? "opacity-70" : ""}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{r.cls.title}</p>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            {[r.cls.subject, `${duration} min`].filter(Boolean).join(" · ")}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ${s.pill}`}>{s.label}</span>
                                        {live && (
                                            <button type="button" onClick={() => onJoin(r.cls.classId || r.cls.id, r.cls.title)} className="rounded-lg bg-[#F87B1B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#E06A0F]">
                                                Join room
                                            </button>
                                        )}
                                        {done && (
                                            <button type="button" onClick={() => router.push(`/recordings/${r.cls.classId || r.cls.id}`)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                                                Recording
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </li>
                    );
                    return i === nowIdx ? [nowMarker, item] : [item];
                })}
                {nowIdx === -1 && nowMarker}
            </ol>
        </div>
    );
}
