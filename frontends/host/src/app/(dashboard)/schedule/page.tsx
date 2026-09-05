"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import Link from "next/link";
import { notifications } from "@mantine/notifications";
import {
    IconBook,
    IconCalendarEvent,
    IconSchool,
    IconLayoutDashboard,
    IconLogout,
    IconPlayerPlay,
    IconSearch,
    IconClock,
    IconSettings,
    IconUsers,
    IconFileText,
    IconTrophy,
    IconUser,
    IconPhone,
    IconMapPin,
    IconMail,
    IconChevronLeft,
    IconChevronRight,
    IconCheck,
    IconTrendingUp,
    IconStar,
    IconAlertCircle,
    IconVideo,
    IconCreditCard,
    IconChevronDown,
    IconPlayerPlay as IconMonitorPlay,
    IconList,
    IconShield,
    IconBell,
    IconBooks,
    IconCalendarTime,
    IconUsersGroup,
    IconClipboardList,
    IconWallet,
    IconWorld,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import {
    TextInput as Input,
    ActionIcon as IconButton,
    Loader,
    Select,
    Avatar,
    Badge,
    Chip,
    Menu as Dropdown,
    TextInput,
} from "@mantine/core";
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

const BookOpen = (p: any) => <IconBooks {...p} />;
const CalendarDays = (p: any) => <IconCalendarTime {...p} />;
const GraduationCap = (p: any) => <IconSchool {...p} />;
const LayoutDashboard = (p: any) => <IconLayoutDashboard {...p} />;
const LogOut = (p: any) => <IconLogout {...p} />;
const Play = (p: any) => <IconPlayerPlay {...p} />;
const Search = (p: any) => <IconSearch {...p} />;
const Settings = (p: any) => <IconSettings {...p} />;
const Users = (p: any) => <IconUsersGroup {...p} />;
const FileText = (p: any) => <IconClipboardList {...p} />;
const Trophy = (p: any) => <IconTrophy {...p} />;
const User = (p: any) => <IconUser {...p} />;
const Phone = (p: any) => <IconPhone {...p} />;
const MapPin = (p: any) => <IconMapPin {...p} />;
const Mail = (p: any) => <IconMail {...p} />;
const ChevronLeft = (p: any) => <IconChevronLeft {...p} />;
const ChevronRight = (p: any) => <IconChevronRight {...p} />;
const ChevronDown = (p: any) => <IconChevronDown {...p} />;
const Check = (p: any) => <IconCheck {...p} />;
const TrendingUp = (p: any) => <IconTrendingUp {...p} />;
const Star = (p: any) => <IconStar {...p} />;
const AlertCircle = (p: any) => <IconAlertCircle {...p} />;
const Video = (p: any) => <IconVideo {...p} />;
const CreditCard = (p: any) => <IconWallet {...p} />;
const Clock = (p: any) => <IconClock {...p} />;

import { useSearchParams } from "next/navigation";

export default function SchedulePage() {
    const searchParams = useSearchParams();
    const batchId = searchParams.get("batchId");
    return <Schedule batchId={batchId || undefined} />;
}

import { ListView } from "./components/ListView";
import { CalendarView } from "./components/CalendarView";
import { TodayView } from "./components/TodayView";

function Schedule({ batchId }: { batchId?: string }) {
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

    const [agendaModalOpen, setAgendaModalOpen] = useState(false);
    const [homeworkTarget, setHomeworkTarget] = useState<string | null>(null);
    const [agendaTarget, setAgendaTarget] = useState<{
        classId: string;
        courseId: string;
        timetableId: string;
        agenda: string;
    } | null>(null);
    const [agendaInput, setAgendaInput] = useState("");
    const [agendaSaving, setAgendaSaving] = useState(false);
    const [reportModalOpen, setReportModalOpen] = useState(false);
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
            onClickFn = () => onJoin(cls.id, cls.title);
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
            <button
                key={`${cls.id}-${Math.random()}`}
                onClick={onClickFn}
                className={`w-full p-3 rounded-lg border text-left transition-all ${statusClasses}`}
            >
                <p className="text-xs font-semibold line-clamp-2 mb-1">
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
            </button>
        );
    };

    return (
        <PageTransition>
            <PageShell
                title="Schedule"
                icon={<CalendarDays size={20} />}
                actions={
                    <>
                        <TextInput
                            size="xs"
                            radius="md"
                            placeholder="Search classes..."
                            leftSection={<Search size={14} />}
                            value={search}
                            onChange={(e) => setSearch(e.currentTarget.value)}
                            w={170}
                        />
                        <Select
                            size="xs"
                            radius="md"
                            placeholder="All Batches"
                            data={batchOptions}
                            value={batchFilter}
                            onChange={setBatchFilter}
                            clearable
                            w={160}
                        />
                        <Select
                            size="xs"
                            radius="md"
                            value={statusFilter}
                            onChange={(v) =>
                                setStatusFilter((v as any) || "ALL")
                            }
                            data={[
                                { value: "ALL", label: "All Status" },
                                {
                                    value: "SCHEDULED",
                                    label: "Upcoming/Current",
                                },
                                { value: "COMPLETED", label: "Completed" },
                                { value: "EXPIRED", label: "Expired" },
                            ]}
                            w={140}
                            classNames={{
                                input: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white",
                            }}
                        />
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
                                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === "today" ? "bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white" : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"}`}
                            >
                                Today
                            </button>
                        </div>
                        {viewMode === "calendar" && (
                            <div className="flex items-center border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden hidden sm:flex">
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
                    </>
                }
            >
                <div className="flex flex-col h-full w-full">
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
                        />
                    )}
                </div>
            </PageShell>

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
