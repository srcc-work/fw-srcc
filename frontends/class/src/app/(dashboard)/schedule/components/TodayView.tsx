import React from "react";
import { ClassItem } from "@/modules/student/StudentContext";
import { useRouter } from "next/navigation";

import { Pencil1 as IconNotes, CheckCircle1 as IconClipboardCheck } from "@tailgrids/icons";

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

// Gmeet-style hourly day timeline - 24 hour rows at 120px/hr (2px/min), events
// absolutely positioned by their real start-time/duration, plus a live "now"
// indicator line. Restores the view this tab originally had before an earlier
// pass replaced it with a stacked agenda-card list.
export function TodayView({ todayClasses, now, statusFilter, getStatus, onJoin, onViewNotes, onViewHomework }: TodayViewProps) {
    const router = useRouter();

    return (
        <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-900 relative">
            <div className="min-h-[2880px] relative mt-4 ml-16 mr-6 mb-10">
                {Array.from({ length: 24 }).map((_, i) => (
                    <div
                        key={i}
                        className="absolute w-full border-t border-slate-200 dark:border-slate-800"
                        style={{ top: `${i * 120}px` }}
                    >
                        <span className="absolute -left-14 -top-3 text-xs text-slate-500 w-10 text-right">
                            {i}:00
                        </span>
                    </div>
                ))}

                {todayClasses.map((cls) => {
                    const status = getStatus(cls);
                    if (
                        statusFilter !== "ALL" &&
                        status !== statusFilter &&
                        !(statusFilter === "SCHEDULED" && status === "CURRENT")
                    )
                        return null;

                    const startTime = new Date(cls.scheduledFor);
                    const duration = Number(cls.duration) || 60;
                    const top = (startTime.getHours() * 60 + startTime.getMinutes()) * 2;
                    const height = duration * 2;

                    const isCurrent = status === "CURRENT";
                    const isCompleted = status === "COMPLETED";
                    const isExpired = status === "EXPIRED";

                    let statusClasses = "";
                    let onClickFn: (() => void) | undefined;
                    if (isCurrent) {
                        statusClasses =
                            "bg-sky-600 border-sky-600 text-white shadow-md cursor-pointer hover:bg-sky-700 z-10";
                        onClickFn = () => onJoin(cls.id);
                    } else if (isCompleted) {
                        statusClasses =
                            "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800/50 dark:text-emerald-300 cursor-pointer hover:bg-emerald-100 z-10";
                        onClickFn = () => router.push(`/recordings/${cls.id}`);
                    } else if (isExpired) {
                        statusClasses =
                            "bg-slate-100 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500 cursor-default opacity-60";
                    } else {
                        statusClasses =
                            "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-default hover:border-sky-300 dark:hover:border-sky-700";
                    }

                    return (
                        <div
                            key={cls.id}
                            onClick={onClickFn}
                            className={`absolute left-0 right-0 ml-4 rounded-lg border p-3 transition-all overflow-hidden ${statusClasses}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                        >
                            <div className="flex justify-between items-start">
                                <p className="text-sm font-semibold line-clamp-1 flex-1 pr-2">{cls.subject ? `${cls.subject} - ${cls.title}` : cls.title}</p>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onViewHomework?.(cls.id);
                                    }}
                                    title="Homework"
                                    className={`shrink-0 rounded-md p-1 hover:opacity-75 ${isCurrent ? "text-white" : "text-slate-500 dark:text-slate-400"}`}
                                >
                                    <IconClipboardCheck size={16} />
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onViewNotes?.(cls.id);
                                    }}
                                    title="Notes"
                                    className={`shrink-0 rounded-md p-1 hover:opacity-75 ${isCurrent ? "text-white" : "text-slate-500 dark:text-slate-400"}`}
                                >
                                    <IconNotes size={16} />
                                </button>
                            </div>
                            <p
                                className={`text-xs mt-1 ${isCurrent ? "text-sky-100" : "text-slate-500 dark:text-slate-400"}`}
                            >
                                {cls.startTime ||
                                    startTime.toLocaleTimeString([], {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    })}{" "}
                                ({duration}m) {isCompleted && " - Completed"} {isExpired && " - Expired"}
                            </p>
                        </div>
                    );
                })}

                {todayClasses.length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <p className="text-slate-500 text-sm">No classes today.</p>
                    </div>
                )}

                {/* Current Time line indicator */}
                <div
                    className="absolute left-0 right-0 border-t-2 border-red-500 z-20 pointer-events-none"
                    style={{ top: `${(now.getHours() * 60 + now.getMinutes()) * 2}px` }}
                >
                    <div className="w-2 h-2 rounded-full bg-red-500 absolute -left-1 -top-[5px]"></div>
                </div>
            </div>
        </div>
    );
}
