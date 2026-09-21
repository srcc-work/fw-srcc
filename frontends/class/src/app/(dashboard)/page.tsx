"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { Button } from "@/components/ui/Button";
import useSWR from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { resolveChartColor } from "@/lib/chartColors";
import {
    PageTransition,
    getClassStatus,
    cardVariants,
} from "@/modules/student/components";
import { TeacherProfileModal } from "@/components/TeacherProfileModal";
import { ApiErrorState } from "@/components/ApiErrorState";
import {
    User2,
    StarIcon,
    Video,
    Book4,
    CalendarTime,
    FileText,
    Fire,
    Wallet2,
    Pencil1,
    OpenBook,
    CheckCircle1,
    LifeGuardTube2,
    ChevronRight,
} from "@tailgrids/icons";

// Icon-tile + bottom divider stat card matching the dashboard-shell design
// (Stitch screen 4abe7616843a482d85ed7862dbd273bd), recolored to the locked
// navy/orange tokens and a solid icon tile instead of Stitch's own tinted
// icon-on-tint treatment (banned duotone pattern, see CLAUDE.md).
function MetricCard({
    label,
    value,
    icon,
    footer,
}: {
    label: string;
    value: React.ReactNode;
    icon: React.ReactNode;
    footer: React.ReactNode;
}) {
    return (
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between">
                <div>
                    <span className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider">
                        {label}
                    </span>
                    <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{value}</div>
                </div>
                <div className="w-10 h-10 rounded-lg bg-[#11224E] text-white flex items-center justify-center shrink-0">
                    {icon}
                </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                {footer}
            </div>
        </div>
    );
}

const fetchAttendance = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return null;
    return apiFetch("/student/attendance-summary", data.session.access_token);
};
const fetchBatches = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/batches", data.session.access_token);
    return res.batches || [];
};
const fetchPayments = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/payments/history", data.session.access_token);
    return res.payments || [];
};
const BookOpen = Book4;
const CalendarDays = CalendarTime;
const User = User2;
const Star = StarIcon;

export default function Dashboard() {
    const { classes, submissions, exams, onJoin, session, user, fullName } = useStudent();
    const router = useRouter();
    const onNavigate = (p: string) => router.push(p);
    const [now, setNow] = useState(Date.now());
    const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(
        null,
    );

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 10000);
        return () => clearInterval(timer);
    }, []);

    const { data: attendanceData, error: attError, mutate: attMutate } = useSWR("/student/attendance-summary", fetchAttendance);
    const { data: batchesData, error: batchesError, mutate: batchesMutate } = useSWR("/student/batches", fetchBatches);
    const { data: paymentsData } = useSWR("/student/payments/history", fetchPayments);

    if (attError) return <ApiErrorState onRetry={() => attMutate()} />;
    if (batchesError) return <ApiErrorState onRetry={() => batchesMutate()} />;

    const pendingPayments = (paymentsData || []).filter((p: any) => p.status === "pending");
    const pendingTotal = pendingPayments.reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
    const nextDuePayment = pendingPayments[0];

    // "Today's Schedule" - bounded to today's calendar date, not just any
    // not-yet-started class. getClassStatus's CURRENT/SCHEDULED covers every
    // future class regardless of day, so without this a student with classes
    // scheduled next week saw them all listed here too.
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);
    const upcoming = classes.filter((item) => {
        const status = getClassStatus(item, now);
        if (status !== "CURRENT" && status !== "SCHEDULED") return false;
        const scheduledFor = new Date(item.scheduledFor).getTime();
        return scheduledFor >= todayStart.getTime() && scheduledFor < todayEnd.getTime();
    });

    const nextSessionItem = [...upcoming].sort(
        (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
    )[0];
    const nextSession = nextSessionItem
        ? {
              time: new Date(nextSessionItem.scheduledFor).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              subject: nextSessionItem.subject || nextSessionItem.title,
          }
        : null;

    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    const classesThisWeek = classes.filter((c) => {
        const d = new Date(c.scheduledFor);
        return d >= startOfWeek && d < endOfWeek;
    }).length;

    const activeSubjects = Array.from(
        new Set((batchesData || []).map((b: any) => b.subject).filter(Boolean)),
    ) as string[];

    const primaryBatch = (batchesData || [])[0];

    // Real day-streak: consecutive calendar days (walking back from today)
    // with at least one COMPLETED class - not a fabricated counter.
    const completedDaySet = new Set(
        classes
            .filter((c) => c.status === "COMPLETED")
            .map((c) => new Date(c.scheduledFor).toDateString()),
    );
    const currentStreak = (() => {
        let streak = 0;
        const cursor = new Date();
        while (completedDaySet.has(cursor.toDateString())) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        }
        return streak;
    })();

    // Real Mon-Sun completion dots for the current calendar week (for the
    // streak card's bottom row), not a fabricated all-green strip.
    const weekDots = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(startOfWeek);
        d.setDate(d.getDate() + i);
        return {
            label: "SMTWTFS"[i],
            done: completedDaySet.has(d.toDateString()),
            isFuture: d > new Date(),
        };
    });

    const submittedExamIds = new Set(submissions.map((s: any) => s.examId || s.id));
    const pendingExams = exams.filter(
        (e: any) => e.isPublished && !submittedExamIds.has(e.id),
    );
    const nextPendingExam = [...pendingExams].sort((a: any, b: any) => {
        const at = a.startTime ? new Date(a.startTime).getTime() : Infinity;
        const bt = b.startTime ? new Date(b.startTime).getTime() : Infinity;
        return at - bt;
    })[0];

    // Real per-subject exercise-completion proxy (published exams attempted vs
    // published exams available) - the Courses/module-progress model Stitch's
    // mockup shows doesn't exist in this product yet, so this is the honest
    // equivalent from data that actually exists, not an invented percentage.
    const subjectProgress = activeSubjects.slice(0, 3).map((subject) => {
        const subjectExams = exams.filter((e: any) => e.isPublished && e.subject === subject);
        const done = subjectExams.filter((e: any) => submittedExamIds.has(e.id)).length;
        const pct = subjectExams.length ? Math.round((done / subjectExams.length) * 100) : 0;
        return { subject, done, total: subjectExams.length, pct };
    });

    const firstName = (fullName || user?.email || "there").split(" ")[0];
    const todayLabel = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    return (
        <PageTransition>
            <div className="relative flex-1 overflow-y-auto no-scrollbar">
            <div className="relative z-10 space-y-6 py-6 px-4 md:px-8 max-w-[1400px] mx-auto w-full">
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="rounded-2xl bg-[#11224E] px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative overflow-hidden"
                >
                    <div className="relative z-10">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#F87B1B] mb-1.5">
                            {todayLabel}
                        </p>
                        <h1 className="text-xl sm:text-2xl font-bold text-white">
                            Welcome back, {firstName}
                        </h1>
                        <p className="text-sm text-white/60 mt-1">
                            {primaryBatch ? `${primaryBatch.name}${primaryBatch.sectionName ? ` - ${primaryBatch.sectionName}` : ""} · ` : ""}
                            <span className="font-mono text-[#F87B1B]">{shortId(user?.id)}</span>
                            {" · "}
                            You have {classesThisWeek} class{classesThisWeek === 1 ? "" : "es"} scheduled this week.
                        </p>
                        {nextSession && (
                            <div className="mt-3 inline-flex items-center gap-2 bg-white/10 border border-white/20 px-2.5 py-1 rounded-full text-xs font-medium text-white/90">
                                <span className="w-2 h-2 rounded-full bg-[#F87B1B] animate-pulse" />
                                <span>
                                    Next Session: <strong className="font-bold">{nextSession.time}</strong> ({nextSession.subject})
                                </span>
                            </div>
                        )}
                    </div>
                    <div className="relative z-10 flex items-center gap-3 shrink-0">
                        {nextSessionItem && getClassStatus(nextSessionItem, now) === "CURRENT" && (
                            <button
                                onClick={() => onJoin(nextSessionItem.classId || nextSessionItem.id)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold px-4 py-2.5 bg-[#F87B1B] text-white hover:bg-[#e06f13] transition-colors whitespace-nowrap"
                            >
                                <Video size={16} /> Join Live Class
                            </button>
                        )}
                        <Link href="/schedule" className="shrink-0">
                            <button className="inline-flex items-center justify-center rounded-lg text-sm font-semibold px-4 py-2.5 bg-white/10 border border-white/20 text-white hover:bg-white/20 transition-colors whitespace-nowrap">
                                View Full Schedule
                            </button>
                        </Link>
                    </div>
                </motion.div>

                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricCard
                        label="Weekly Streak"
                        value={`${currentStreak} Day${currentStreak === 1 ? "" : "s"}`}
                        icon={<Fire size={20} />}
                        footer={
                            <div className="flex items-center justify-between">
                                {weekDots.map((d, i) => (
                                    <div key={i} className="text-center">
                                        <span
                                            className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[9px] font-bold mb-0.5 ${
                                                d.done
                                                    ? "bg-[#F87B1B] text-white"
                                                    : d.isFuture
                                                      ? "border border-dashed border-slate-300 dark:border-slate-700 text-transparent"
                                                      : "bg-slate-100 dark:bg-slate-800 text-transparent"
                                            }`}
                                        >
                                            {d.done ? "✓" : ""}
                                        </span>
                                        <br />
                                        {d.label}
                                    </div>
                                ))}
                            </div>
                        }
                    />
                    <MetricCard
                        label="Attendance"
                        value={attendanceData?.classesTracked ? `${attendanceData.overallPercentage}%` : "-"}
                        icon={<CheckCircle1 size={20} />}
                        footer={
                            attendanceData?.classesTracked ? (
                                <div className="flex items-center justify-between">
                                    <span
                                        className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                                            attendanceData.overallPercentage >= 85
                                                ? "text-white bg-emerald-600"
                                                : "text-white bg-amber-600"
                                        }`}
                                    >
                                        {attendanceData.overallPercentage >= 85 ? "Excellent Standing" : "Needs Improvement"}
                                    </span>
                                    <span>{attendanceData.classesTracked} sessions</span>
                                </div>
                            ) : (
                                "No data yet"
                            )
                        }
                    />
                    <MetricCard
                        label="Pending Exercises"
                        value={pendingExams.length}
                        icon={<Pencil1 size={20} />}
                        footer={
                            pendingExams.length > 0 ? (
                                <span className="truncate block" title={nextPendingExam?.title}>
                                    Next: {nextPendingExam?.title || "Untitled"}
                                </span>
                            ) : (
                                "All caught up"
                            )
                        }
                    />
                    <MetricCard
                        label="Active Subjects"
                        value={activeSubjects.length}
                        icon={<BookOpen size={20} />}
                        footer={activeSubjects.slice(0, 3).join(", ") || "None yet"}
                    />
                </section>

                <section className="grid gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-8 flex flex-col gap-6">
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.2 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 shadow-sm"
                    >
                        <div className="mb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <CalendarDays
                                    size={18}
                                    className="text-[#F87B1B]"
                                />{" "}
                                Today&apos;s Schedule
                            </h2>
                            <Link href="/schedule">
                                <button className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors">
                                    View Calendar
                                </button>
                            </Link>
                        </div>

                        <div className="space-y-3 max-h-[360px] overflow-y-auto no-scrollbar pr-1">
                            {upcoming.map((item) => {
                                const status = getClassStatus(item, now);
                                const isCurrent = status === "CURRENT";
                                return (
                                    <div
                                        key={item.id}
                                        className={`relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border transition-colors ${
                                            isCurrent
                                                ? "border-[#F87B1B] bg-[#11224E]/[0.04] dark:bg-[#F87B1B]/[0.06]"
                                                : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30"
                                        }`}
                                    >
                                        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 w-full sm:w-auto">
                                            <div className="text-center w-14 shrink-0">
                                                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                                                    {(item as any).startTime ||
                                                        new Date(item.scheduledFor).toLocaleTimeString([], {
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        })}
                                                </span>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-medium text-sm text-slate-900 dark:text-white flex items-center gap-2 min-w-0 flex-wrap">
                                                    {item.subject && (
                                                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#11224E] dark:text-amber-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                                            {item.subject}
                                                        </span>
                                                    )}
                                                    <span className="line-clamp-2 break-words">{item.title}</span>
                                                    {isCurrent && (
                                                        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] uppercase font-bold tracking-wider shrink-0">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>{" "}
                                                            LIVE
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1 flex-wrap">
                                                    {item.teacherName && (
                                                        <span
                                                            className="flex items-center gap-1 cursor-pointer hover:text-[#F87B1B] transition-colors"
                                                            onClick={() =>
                                                                setSelectedTeacherId(
                                                                    (item as any).teacherId,
                                                                )
                                                            }
                                                        >
                                                            <User size={10} /> {item.teacherName}
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="w-full sm:w-auto flex sm:block justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100 dark:border-slate-800">
                                            {isCurrent ? (
                                                <Button
                                                    onClick={() => onJoin(item.classId || item.id)}
                                                    variant="filled"
                                                    color={resolveChartColor("ocean.6")}
                                                    size="sm"
                                                    fullWidth
                                                    className="sm:w-auto"
                                                    leftSection={<span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>}
                                                >
                                                    Enter Classroom
                                                </Button>
                                            ) : (
                                                <button
                                                    disabled
                                                    className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shadow-sm border border-slate-200 dark:border-slate-700 cursor-not-allowed"
                                                >
                                                    Scheduled
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                            {upcoming.length === 0 && (
                                <div className="flex-1 flex flex-col items-center justify-center py-10">
                                    <CalendarDays size={24} className="text-slate-300 dark:text-slate-700 mb-3" />
                                    <p className="text-slate-500 text-sm font-medium">No active sessions</p>
                                </div>
                            )}
                        </div>
                    </motion.div>

                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.3 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 shadow-sm"
                    >
                        <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <OpenBook size={18} className="text-[#F87B1B]" /> Continue Practicing
                            </h2>
                            <Link href="/exercises" className="text-xs font-semibold text-[#F87B1B] hover:text-[#e06f13] flex items-center gap-1">
                                All Exercises <ChevronRight size={14} />
                            </Link>
                        </div>
                        {subjectProgress.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                {subjectProgress.map((s) => (
                                    <div key={s.subject} className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-center justify-between">
                                                <span className="text-[11px] font-bold uppercase tracking-wider text-[#11224E] dark:text-amber-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                                    {s.subject}
                                                </span>
                                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{s.pct}%</span>
                                            </div>
                                            <p className="text-[11px] text-slate-500 mt-2">
                                                {s.done} of {s.total} exercise{s.total === 1 ? "" : "s"} completed
                                            </p>
                                            <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
                                                <div className="bg-[#F87B1B] h-1.5 rounded-full" style={{ width: `${s.pct}%` }} />
                                            </div>
                                        </div>
                                        <Link href="/exercises" className="mt-4">
                                            <button className="w-full bg-[#11224E] hover:bg-[#0d1a3d] text-white text-xs font-semibold py-2 rounded-lg transition-colors">
                                                Practice Now
                                            </button>
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-slate-400 text-center py-6">No active subjects yet.</p>
                        )}
                    </motion.div>
                    </div>

                    <div className="lg:col-span-4 flex flex-col gap-6">
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.25 }}
                        className="rounded-xl p-5 shadow-sm bg-[#11224E]"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-white/60">Fees</span>
                            {nextDuePayment && (
                                <span className="text-xs font-semibold text-white bg-white/15 px-2 py-0.5 rounded-full">
                                    Due
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-3 mb-1">
                            <div className="w-10 h-10 rounded-lg bg-[#F87B1B] flex items-center justify-center shrink-0">
                                <Wallet2 size={20} className="text-white" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold text-white">
                                    {pendingPayments.length > 0 ? `₹${pendingTotal.toLocaleString("en-IN")}` : "₹0"}
                                </p>
                                <p className="text-xs text-white/60">
                                    {pendingPayments.length > 0
                                        ? `${pendingPayments.length} payment${pendingPayments.length === 1 ? "" : "s"} pending`
                                        : "No pending fees"}
                                </p>
                            </div>
                        </div>
                        <Link href="/profile" className="block mt-4">
                            <button className="w-full inline-flex items-center justify-center rounded-lg text-sm font-semibold px-4 py-2 bg-[#F87B1B] text-white hover:bg-[#e06f13] transition-colors">
                                {pendingPayments.length > 0 ? "View & Pay Now" : "View Payment History"}
                            </button>
                        </Link>
                    </motion.div>

                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.3 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 shadow-sm flex flex-col"
                    >
                        <div className="mb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <Star size={18} className="text-[#F87B1B]" /> Recent Test Performance
                            </h2>
                            <Link href="/exercises">
                                <button className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors">
                                    View all
                                </button>
                            </Link>
                        </div>

                        <div className="space-y-3 max-h-[280px] overflow-y-auto no-scrollbar pr-1">
                            {submissions.slice(0, 5).map((sub) => {
                                const pct = sub.maxScore ? Math.round(((sub.score || 0) / sub.maxScore) * 100) : 0;
                                return (
                                    <div
                                        key={sub.id}
                                        className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30"
                                    >
                                        <div className="flex justify-between items-start gap-2">
                                            <div className="min-w-0">
                                                <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                                    {sub.title || "Untitled Assessment"}
                                                </h5>
                                                <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                                                    {sub.courseTitle || "Course"} · {sub.category}
                                                </p>
                                            </div>
                                            {pct >= 90 && (
                                                <span className="bg-[#F87B1B] text-white text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0">
                                                    Top Score
                                                </span>
                                            )}
                                        </div>
                                        <div className="mt-2 flex items-center justify-between text-xs">
                                            <div>
                                                <span className="font-bold text-slate-900 dark:text-white text-sm">{sub.score ?? 0}</span>
                                                <span className="text-slate-400">/{sub.maxScore ?? 100}</span>
                                            </div>
                                            <span className="text-[11px] font-medium text-slate-500">{pct}%</span>
                                        </div>
                                    </div>
                                );
                            })}
                            {submissions.length === 0 && (
                                <div className="flex-1 flex flex-col items-center justify-center py-10">
                                    <FileText size={24} className="text-slate-300 dark:text-slate-700 mb-3" />
                                    <p className="text-slate-500 text-sm font-medium">No tests completed</p>
                                </div>
                            )}
                        </div>
                    </motion.div>

                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.35 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm"
                    >
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-3">
                            <LifeGuardTube2 size={18} className="text-[#F87B1B]" /> Need Help?
                        </h3>
                        <p className="text-xs text-slate-500 mb-3">
                            Stuck on a concept or facing an issue? Reach the support desk directly.
                        </p>
                        <Link href="/support" className="block">
                            <button className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold py-2 rounded-lg transition-colors">
                                Go to Support
                            </button>
                        </Link>
                    </motion.div>
                    </div>
                </section>
            </div>
            </div>

            <TeacherProfileModal
                userId={selectedTeacherId || ""}
                opened={!!selectedTeacherId}
                onClose={() => setSelectedTeacherId(null)}
                token={session?.access_token || ""}
            />
        </PageTransition>
    );
}
