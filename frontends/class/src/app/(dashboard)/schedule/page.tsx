"use client";
import { useScreen } from "@/hooks/useScreen";
import { classPlace } from "@/lib/format";
import { useEffect, useState } from "react";
import { Select, Tabs } from "@/components/ui/FormFields";
import { useStudent, ClassItem } from "@/modules/student/StudentContext";
import { PageTransition, getClassStatus } from "@/modules/student/components";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { useSearchParams } from "next/navigation";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";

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
import { ClassDetailsModal } from "./components/ClassDetailsModal";
import { ClassCalendar, type CalendarEvent, type CalendarTone } from "@/components/ClassCalendar";
import { useCalendarDates } from "@/hooks/useCalendarDates";

const CALENDAR_TONE: Record<string, CalendarTone> = { SCHEDULED: "upcoming", CURRENT: "live", COMPLETED: "done", EXPIRED: "missed" };

function Schedule({ batchId }: { batchId?: string }) {
    const dates = useCalendarDates();
    const { classes: defaultClasses, onJoin, session } = useStudent();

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
    const [notesTarget, setNotesTarget] = useScreen<string | null>("notes", null, (id) => id);
    const [homeworkTarget, setHomeworkTarget] = useScreen<string | null>("homework", null, (id) => id);

    const loading = false;

    const [openId, setOpenId] = useScreen<string | null>("class", null, (id) => id);
    const [now, setNow] = useState(new Date());
    const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
    const [statusFilter, setStatusFilter] = useState<
        "ALL" | "SCHEDULED" | "COMPLETED" | "EXPIRED"
    >("ALL");

    // Notification deep-links land here as ?highlight=<classId> - force the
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

    const getStatus = (cls: ClassItem) => {
        return getClassStatus(cls, now.getTime());
    };

    const shownInCalendar = classes.filter((c) => {
        const s = getStatus(c);
        return statusFilter === "ALL" || s === statusFilter || (statusFilter === "SCHEDULED" && s === "CURRENT");
    });
    const events: CalendarEvent[] = shownInCalendar.map((c) => ({
        id: c.id, title: c.title, detail: [classPlace(c) ?? "Online", c.teacherName].filter(Boolean).join(", "), start: new Date(c.scheduledFor), minutes: Number(c.duration) || 60, tone: CALENDAR_TONE[getStatus(c)] ?? "upcoming",
    }));
    const opened = openId ? classes.find((c) => c.id === openId) : undefined;

    return (
        <PageTransition>
            <PageShell>
                <SubNavbar
                    tabs={
                        <Tabs
                            value={viewMode}
                            onChange={(v) => setViewMode(v as "list" | "calendar")}
                            items={[
                                { value: "calendar", label: "Calendar" },
                                { value: "list", label: "List" },
                            ]}
                        />
                    }
                    actions={
                        <div className="flex items-center gap-2">
                            <Select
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
                                    { value: "EXPIRED", label: "Missed" },
                                ]}
                                className="shrink-0"
                                style={{ width: 110 }}
                            />
                        </div>
                    }
                />
                <div className="mx-auto flex w-full max-w-[1280px] flex-col">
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
                    ) : (
                        <div className="p-4 sm:p-6"><ClassCalendar dates={dates} events={events} now={now} onSelect={setOpenId} /></div>
                    )}
                    {opened && (
                        <ClassDetailsModal
                            cls={opened}
                            status={getStatus(opened)}
                            onClose={() => setOpenId(null)}
                            onJoin={() => { setOpenId(null); onJoin(opened.id); }}
                            onNotes={() => { setOpenId(null); setNotesTarget(opened.classId || opened.id); }}
                            onHomework={() => { setOpenId(null); setHomeworkTarget(opened.classId || opened.id); }}
                            onAttendance={() => { setOpenId(null); setAttendanceTarget(opened); }}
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
