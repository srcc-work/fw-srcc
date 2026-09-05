"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Select, ActionIcon } from "@mantine/core";
import { useStudent, ClassItem } from "@/modules/student/StudentContext";
import { PageTransition, getClassStatus } from "@/modules/student/components";
import { PageShell } from "@/components/PageShell";
import { useSearchParams } from "next/navigation";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import {
    IconCalendar as CalendarDays,
    IconChevronLeft as ChevronLeft,
    IconChevronRight as ChevronRight,
    IconNotes,
} from "@tabler/icons-react";

export default function SchedulePage() {
    const searchParams = useSearchParams();
    const batchId = searchParams.get("batchId");
    return <Schedule batchId={batchId || undefined} />;
}

import { TeacherProfileModal } from "@/components/TeacherProfileModal";
import { ClassReportModal } from "@/components/ClassReportModal";
import { NotesModal } from "@/components/NotesModal";
import { HomeworkModal } from "@/components/HomeworkModal";
import { ListView } from "./components/ListView";
import { CalendarView } from "./components/CalendarView";
import { TodayView } from "./components/TodayView";

function Schedule({ batchId }: { batchId?: string }) {
    const { classes: defaultClasses, onJoin, session } = useStudent();
    const router = useRouter();

    // A batchId in the URL filters the schedule down to just that batch's classes
    // (e.g. deep-linked from a Batches card); omit it to see everything.
    const classes = batchId
        ? defaultClasses.filter((c) => c.batchId === batchId || c.courseId === batchId)
        : defaultClasses;
    const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(
        null,
    );
    const [attendanceTarget, setAttendanceTarget] = useState<ClassItem | null>(
        null,
    );
    const [notesTarget, setNotesTarget] = useState<string | null>(null);
    const [homeworkTarget, setHomeworkTarget] = useState<string | null>(null);

    const loading = false;

    const [currentDate, setCurrentDate] = useState(new Date());
    const [now, setNow] = useState(new Date());
    const [viewMode, setViewMode] = useState<"calendar" | "today" | "list">(
        "list",
    );
    const [statusFilter, setStatusFilter] = useState<
        "ALL" | "SCHEDULED" | "COMPLETED" | "EXPIRED"
    >("ALL");

    // Notification deep-links land here as ?highlight=<classId> — force the
    // list view (the only view with a per-class scroll target) and clear any
    // status filter so the highlighted class is guaranteed to be rendered.
    const highlightSearchParams = useSearchParams();
    useEffect(() => {
        if (highlightSearchParams.get("highlight")) {
            setViewMode("list");
            setStatusFilter("ALL");
        }
        
        const notesOpenParam = highlightSearchParams.get("notesOpen");
        if (notesOpenParam) {
            setNotesTarget(notesOpenParam);
            const url = new URL(window.location.href);
            url.searchParams.delete("notesOpen");
            window.history.replaceState({}, '', url);
        }
    }, [highlightSearchParams]);
    useHighlightFromQuery("class");

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    const getStartOfWeek = (d: Date) => {
        const date = new Date(d);
        const diff = date.getDate() - date.getDay();
        return new Date(date.setDate(diff));
    };

    const [startOfWeek, setStartOfWeek] = useState(getStartOfWeek(currentDate));
    const nextWeek = () => {
        const next = new Date(startOfWeek);
        next.setDate(next.getDate() + 7);
        setStartOfWeek(next);
    };
    const prevWeek = () => {
        const prev = new Date(startOfWeek);
        prev.setDate(prev.getDate() - 7);
        setStartOfWeek(prev);
    };
    const goToToday = () => setStartOfWeek(getStartOfWeek(new Date()));

    const monthName = startOfWeek.toLocaleString("default", { month: "long" });
    const year = startOfWeek.getFullYear();
    const days = Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(startOfWeek);
        d.setDate(d.getDate() + i);
        return d;
    });
    const timeSlots = Array.from({ length: 24 }).map((_, i) => i);

    const getStatus = (cls: ClassItem) => {
        return getClassStatus(cls, now.getTime());
    };

    const getSlotClasses = (date: Date, hour: number) => {
        return classes.filter((c) => {
            const d = new Date(c.scheduledFor);
            return (
                d.getFullYear() === date.getFullYear() &&
                d.getMonth() === date.getMonth() &&
                d.getDate() === date.getDate() &&
                d.getHours() === hour
            );
        });
    };

    const todayClasses = classes.filter((c) => {
        const d = new Date(c.scheduledFor);
        return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth() &&
            d.getDate() === now.getDate()
        );
    });

    const renderCard = (cls: ClassItem) => {
        const status = getStatus(cls);
        if (
            statusFilter !== "ALL" &&
            status !== statusFilter &&
            !(statusFilter === "SCHEDULED" && status === "CURRENT")
        )
            return null;

        const isCurrent = status === "CURRENT";
        const isCompleted = status === "COMPLETED";
        const isExpired = status === "EXPIRED";

        const startTime = new Date(cls.scheduledFor);
        let statusClasses = "";
        let onClickFn = undefined;

        if (isCurrent) {
            statusClasses =
                "bg-sky-600 border-sky-600 text-white shadow-md cursor-pointer hover:bg-sky-700";
            onClickFn = () => onJoin(cls.id);
        } else if (isCompleted) {
            statusClasses =
                "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800/50 dark:text-emerald-300 cursor-pointer hover:bg-emerald-100";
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
                className={`w-full p-3 rounded-lg border text-left transition-all relative ${statusClasses}`}
                role="button"
            >
                <div className="absolute top-1 right-1">
                    <ActionIcon
                        variant="subtle"
                        size="sm"
                        color={isCurrent ? "white" : "gray"}
                        onClick={(e) => {
                            e.stopPropagation();
                            setNotesTarget(cls.id);
                        }}
                    >
                        <IconNotes size={14} />
                    </ActionIcon>
                </div>
                <p className="text-xs font-semibold line-clamp-2 mb-1 pr-6">
                    {cls.title}
                </p>
                <p
                    className={`text-[10px] ${isCurrent ? "text-sky-100" : "text-slate-500 dark:text-slate-400"}`}
                >
                    {cls.startTime ||
                        startTime.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                        })}{" "}
                    {isCompleted && "(Done)"} {isExpired && "(Expired)"}
                </p>
            </div>
        );
    };

    return (
        <PageTransition>
            <PageShell
                title="Schedule"
                icon={<CalendarDays size={20} />}
                actions={
                    <div className="flex items-center justify-between w-full md:w-auto gap-2">
                        <div className="flex items-center gap-2 shrink-0">
                            <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
                                <button
                                    onClick={() => setViewMode("list")}
                                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === "list" ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
                                >
                                    List View
                                </button>
                                <button
                                    onClick={() => setViewMode("calendar")}
                                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === "calendar" ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
                                >
                                    Calendar
                                </button>
                                <button
                                    onClick={() => setViewMode("today")}
                                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === "today" ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
                                >
                                    Today
                                </button>
                            </div>
                            {viewMode === "calendar" && (
                                <div className="hidden sm:flex items-center border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shrink-0">
                                    <button
                                        onClick={prevWeek}
                                        className="p-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors border-r border-slate-200 dark:border-slate-800"
                                    >
                                        <ChevronLeft size={16} />
                                    </button>
                                    <button
                                        onClick={goToToday}
                                        className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors border-r border-slate-200 dark:border-slate-800"
                                    >
                                        Today
                                    </button>
                                    <button
                                        onClick={nextWeek}
                                        className="p-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                                    >
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            )}
                        </div>
                        <Select
                            size="xs"
                            radius="md"
                            value={statusFilter}
                            onChange={(v) =>
                                setStatusFilter((v as any) || "ALL")
                            }
                            data={[
                                { value: "ALL", label: "All" },
                                {
                                    value: "SCHEDULED",
                                    label: "Upcoming",
                                },
                                { value: "COMPLETED", label: "Done" },
                                { value: "EXPIRED", label: "Expired" },
                            ]}
                            w={110}
                            className="shrink-0"
                            classNames={{
                                input: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white !px-2",
                            }}
                        />
                    </div>
                }
            >
                <div className="flex flex-col h-full w-full">
                    {viewMode === "list" ? (
                        <ListView
                            classes={classes}
                            getStatus={getStatus}
                            statusFilter={statusFilter}
                            onJoin={onJoin}
                            onViewAttendance={(id) =>
                                setAttendanceTarget(
                                    classes.find((c) => c.id === id) || null,
                                )
                            }
                            onViewNotes={(id) => setNotesTarget(id)}
                            onViewHomework={(id) => setHomeworkTarget(id)}
                        />
                    ) : viewMode === "calendar" ? (
                        <CalendarView
                            days={days}
                            timeSlots={timeSlots}
                            now={now}
                            getSlotClasses={getSlotClasses}
                            renderCard={renderCard}
                        />
                    ) : (
                        <TodayView
                            todayClasses={todayClasses}
                            allClasses={classes}
                            now={now}
                            statusFilter={statusFilter}
                            getStatus={getStatus}
                            onJoin={onJoin}
                            onViewNotes={(id) => setNotesTarget(id)}
                            onViewHomework={(id) => setHomeworkTarget(id)}
                        />
                    )}
                    <TeacherProfileModal
                        userId={selectedTeacherId || ""}
                        opened={!!selectedTeacherId}
                        onClose={() => setSelectedTeacherId(null)}
                        token={session?.access_token || ""}
                    />
                    <ClassReportModal
                        opened={!!attendanceTarget}
                        onClose={() => setAttendanceTarget(null)}
                        classId={attendanceTarget?.id || null}
                        classTitle={attendanceTarget?.title}
                        token={session?.access_token}
                    />
                    <HomeworkModal
                        opened={!!homeworkTarget}
                        onClose={() => setHomeworkTarget(null)}
                        classId={homeworkTarget || undefined}
                        token={session?.access_token}
                    />
                    <NotesModal
                        opened={!!notesTarget}
                        onClose={() => setNotesTarget(null)}
                        classId={notesTarget || undefined}
                        token={session?.access_token}
                    />
                </div>
            </PageShell>
        </PageTransition>
    );
}
