"use client";
import { useScreen } from "@/hooks/useScreen";
import { useEffect, useState, useCallback } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import Link from "next/link";
import { useNotifications } from "@/lib/toast";
import { CalendarTime } from "@tailgrids/icons";
import { motion, AnimatePresence } from "motion/react";
import { TextInput } from "@/components/ui/FormFields";
import { Select } from "@/components/ui/FormFields";
import { AgendaModal } from "@/components/AgendaModal";
import { HomeworkModal } from "@/components/HomeworkModal";
import { ClassReportModal } from "@/components/ClassReportModal";
import { apiFetch } from "@/lib/portal";
import { supabase } from "@/lib/portal";
import {
    useTeacher,
    ClassItem,
    StudentItem,
    EarningItem,
    ExamItem,
    PortalUser,
} from "@/modules/teacher/TeacherContext";
import {
    PageTransition,
    formatDate,
    formatCurrency,
    getClassStatus,
} from "@/modules/teacher/components";
import { PageShell } from "@/components/PageShell";

import { useSearchParams } from "next/navigation";

export default function SchedulePage() {
    const searchParams = useSearchParams();
    const batchId = searchParams.get("batchId");
    return <Schedule batchId={batchId || undefined} />;
}

import { ListView } from "./components/ListView";
import { ClassDetailsModal } from "./components/ClassDetailsModal";
import { ClassCalendar, type CalendarEvent, type CalendarTone } from "@/components/ClassCalendar";
import { useCalendarDates } from "@/hooks/useCalendarDates";
import { SegmentedControl } from "@/components/ui/FormFields";
import { classPlace } from "@/lib/format";
import { ScheduleFilterRail } from "./components/ScheduleFilterRail";

const CALENDAR_TONE: Record<string, CalendarTone> = { SCHEDULED: "upcoming", CURRENT: "live", COMPLETED: "done", EXPIRED: "missed" };

function Schedule({ batchId }: { batchId?: string }) {
    const dates = useCalendarDates();
    const notifications = useNotifications();
    const {
        classes: defaultClasses,
        onJoin,
        session,
        refreshData,
    } = useTeacher();
    const router = useRouter();

    const [search, setSearch] = useState("");
    const [batchFilter, setBatchFilter] = useState<string | null>(batchId || null);
    const { data: batchesData } = useSWR(
        session ? ["/teacher/batches", session.access_token] : null,
        async ([url, token]: [string, string]) => apiFetch(url, token),
    );
    const batchOptions = (batchesData?.batches || []).map((b: any) => ({
        value: b.id,
        label: b.name,
    }));

    // A batchId in the URL filters the schedule down to just that batch's classes
    // (e.g. deep-linked from a Batches card); omit it to see everything. The
    // in-page batch/search filters layer on top of that.
    const classes = defaultClasses
        .filter((c: ClassItem) =>
            batchFilter ? c.batchId === batchFilter || c.courseId === batchFilter : true,
        )
        .filter((c: ClassItem) => c.title.toLowerCase().includes(search.toLowerCase()));

    const [agendaModalOpen, setAgendaModalOpen] = useScreen("agenda", false);
    const [homeworkTarget, setHomeworkTarget] = useScreen<string | null>("homework", null, (id) => id);
    const [agendaTarget, setAgendaTarget] = useState<{
        classId: string;
        courseId: string;
        timetableId: string;
        agenda: string;
    } | null>(null);
    const [agendaInput, setAgendaInput] = useState("");
    const [agendaSaving, setAgendaSaving] = useState(false);
    const [reportModalOpen, setReportModalOpen] = useScreen("report", false);
    const [reportTarget, setReportTarget] = useState<{ classId: string; title: string } | null>(null);

    const handleSaveAgenda = async () => {
        if (!agendaTarget || !session) return;
        setAgendaSaving(true);
        try {
            await apiFetch(
                `/teacher/timetables/${agendaTarget.timetableId}/agenda`,
                session.access_token,
                {
                    method: "PUT",
                    body: JSON.stringify({ agenda: agendaInput }),
                },
            );
            setAgendaModalOpen(false);
            refreshData();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setAgendaSaving(false);
        }
    };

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
        id: c.id, title: c.title, detail: classPlace(c) ?? "Online", start: new Date(c.scheduledFor), minutes: Number(c.duration) || 60, tone: CALENDAR_TONE[getStatus(c)] ?? "upcoming",
    }));
    const opened = openId ? classes.find((c) => c.id === openId) : undefined;

    return (
        <PageTransition>
            <PageShell
                title="Timetable"
                icon={<CalendarTime size={20} />}
                actions={
                    <SegmentedControl value={viewMode} onChange={(v) => setViewMode(v as "calendar" | "list")} data={[{ value: "calendar", label: "Calendar" }, { value: "list", label: "List" }]} />
                }
            >
                <div className="mx-auto flex w-full max-w-[1280px] flex-col lg:min-h-[calc(100vh-8rem)] lg:flex-row">
                    <ScheduleFilterRail
                        search={search}
                        onSearch={setSearch}
                        batches={batchOptions}
                        batchFilter={batchFilter}
                        onBatch={setBatchFilter}
                        status={statusFilter}
                        onStatus={setStatusFilter}
                    />
                    <div className="flex flex-col flex-1 min-w-0">
                    {viewMode === "list" ? (
                        <ListView
                            classes={classes}
                            getStatus={getStatus}
                            statusFilter={statusFilter}
                            onJoin={onJoin}
                            setAgendaTarget={setAgendaTarget}
                            setAgendaModalOpen={setAgendaModalOpen}
                            onViewHomework={(classId) => setHomeworkTarget(classId)}
                            onViewReport={(classId, title) => {
                                setReportTarget({ classId, title });
                                setReportModalOpen(true);
                            }}
                        />
                    ) : (
                        <div className="p-4 sm:p-6"><ClassCalendar dates={dates} events={events} now={now} onSelect={setOpenId} /></div>
                    )}
                    </div>
                </div>
            </PageShell>

            {opened && (
                <ClassDetailsModal
                    cls={opened}
                    status={getStatus(opened)}
                    onClose={() => setOpenId(null)}
                    onJoin={() => { setOpenId(null); onJoin(opened.classId || opened.id, opened.title); }}
                    onAgenda={opened.courseId && opened.timetableId ? () => {
                        setOpenId(null);
                        setAgendaTarget({ classId: opened.id, courseId: opened.courseId!, timetableId: opened.timetableId!, agenda: opened.agenda || "" });
                        setAgendaModalOpen(true);
                    } : undefined}
                    onHomework={() => { setOpenId(null); setHomeworkTarget(opened.classId || opened.id); }}
                    onReport={() => { setOpenId(null); setReportTarget({ classId: opened.classId || opened.id, title: opened.title }); setReportModalOpen(true); }}
                />
            )}

            <AgendaModal
                opened={agendaModalOpen}
                onClose={() => setAgendaModalOpen(false)}
                value={agendaInput}
                onChange={setAgendaInput}
                onSave={handleSaveAgenda}
                saving={agendaSaving}
                classId={agendaTarget?.classId}
                token={session?.access_token}
            />
            <HomeworkModal
                opened={!!homeworkTarget}
                onClose={() => setHomeworkTarget(null)}
                classId={homeworkTarget || undefined}
                token={session?.access_token}
            />
            <ClassReportModal
                opened={reportModalOpen}
                onClose={() => setReportModalOpen(false)}
                classId={reportTarget?.classId ?? null}
                classTitle={reportTarget?.title}
                token={session?.access_token}
            />
        </PageTransition>
    );
}
