"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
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
    IconInfoCircle,
} from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import {
    Button,
    TextInput as Input,
    ActionIcon as IconButton,
    Loader,
    Select,
    Textarea,
    Avatar,
    Badge,
    Chip,
    Menu as Dropdown,
    Tooltip,
} from "@mantine/core";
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
    formatCurrencyCompact,
    getClassStatus,
    cardVariants,
} from "@/modules/teacher/components";
import { StatCard } from "@/components/ui/StatCard";
import { TrendChart } from "@/components/charts/TrendChart";
import { CompareChart } from "@/components/charts/CompareChart";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";
import { IconDownload } from "@tabler/icons-react";

function downloadDashboardReport(classes: any[], earnings: any[], students: any[]) {
    const header = ["Section", "Field", "Value"];
    const rows: string[][] = [
        ["Summary", "Total classes", String(classes.length)],
        ["Summary", "Total students", String(students.length)],
        ["Summary", "Total earnings", String(earnings.reduce((s, e) => s + e.amount, 0))],
        ...earnings.map((e) => ["Earnings", e.classTitle || "", `${e.amount} (${e.status})`]),
    ];
    const csv = [header, ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dashboard-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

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

export default function Dashboard() {
    const { classes, students, earnings, onJoin, user, fullName } = useTeacher();
    const router = useRouter();
    const onNavigate = (p: string) => router.push(p);
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 10000);
        return () => clearInterval(timer);
    }, []);

    const upcoming = classes.filter((item) => {
        const status = getClassStatus(item, now);
        return status === "CURRENT" || status === "SCHEDULED";
    });

    const completedCount = classes.filter(
        (item) => item.status === "COMPLETED",
    ).length;

    const todayStr = new Date().toDateString();
    const classesToday = classes.filter(
        (c) => new Date(c.scheduledFor).toDateString() === todayStr,
    ).length;

    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const completedThisWeek = classes.filter(
        (c) => c.status === "COMPLETED" && new Date(c.scheduledFor) >= startOfWeek,
    ).length;

    const thisMonthEarningEntries = earnings.filter((e) => new Date(e.date).getMonth() === new Date().getMonth());
    const thisMonthPaid = thisMonthEarningEntries.filter((e) => e.status === "PAID").reduce((sum, e) => sum + e.amount, 0);
    const thisMonthPending = thisMonthEarningEntries.filter((e) => e.status !== "PAID").reduce((sum, e) => sum + e.amount, 0);

    // Classes over the last 14 days, bucketed by day — the chart wrappers
    // (TrendChart/CompareChart) already exist in this app as the canonical
    // source that admin/learn sync from, but nothing in host itself ever
    // actually rendered one.
    const classesTrend = (() => {
        const days: { date: string; classes: number }[] = [];
        const today = new Date();
        for (let i = 13; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            const key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
            const count = classes.filter((c) => {
                const cd = new Date(c.scheduledFor);
                return cd.toDateString() === d.toDateString();
            }).length;
            days.push({ date: key, classes: count });
        }
        return days;
    })();

    // Earnings over the last 6 months, bucketed by month.
    const earningsTrend = (() => {
        const months: { month: string; earnings: number }[] = [];
        const today = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
            const key = d.toLocaleDateString("en-US", { month: "short" });
            const total = earnings
                .filter((e) => {
                    const ed = new Date(e.date);
                    return ed.getFullYear() === d.getFullYear() && ed.getMonth() === d.getMonth();
                })
                .reduce((sum, e) => sum + e.amount, 0);
            months.push({ month: key, earnings: total });
        }
        return months;
    })();

    const firstName = (fullName || user?.user_metadata?.full_name || user?.email || "there").split(" ")[0];
    const todayLabel = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    return (
        <PageTransition>
            <div className="relative flex-1 overflow-y-auto no-scrollbar">
                <GradientMesh variant="subtle" />
                <div className="relative z-10 space-y-6 py-6 md:px-6 max-w-[1400px] mx-auto w-full">
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex items-center justify-between flex-wrap gap-2"
                >
                    <div>
                        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                            Welcome back, {firstName}
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">{todayLabel}</p>
                    </div>
                    <Button
                        variant="outline"
                        color="ocean"
                        radius="md"
                        leftSection={<IconDownload size={16} />}
                        disabled={earnings.length === 0 && classes.length === 0}
                        onClick={() => downloadDashboardReport(classes, earnings, students)}
                    >
                        Export Reports
                    </Button>
                </motion.div>

                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatCard
                        label="Upcoming"
                        value={upcoming.length}
                        hint="Pending sessions"
                        icon={<CalendarDays size={20} />}
                        delay={0.1}
                        trend={classesToday > 0 ? { label: `${classesToday} today` } : undefined}
                        onClick={() => onNavigate("/schedule")}
                    />
                    <StatCard
                        label="Completed"
                        value={completedCount}
                        hint="Classes taught"
                        icon={<Video size={20} />}
                        delay={0.2}
                        trend={completedThisWeek > 0 ? { label: `${completedThisWeek} this week` } : undefined}
                        onClick={() => onNavigate("/recordings")}
                    />
                    <StatCard
                        label="Total Students"
                        value={students.length}
                        hint="Active learners"
                        icon={<Users size={20} />}
                        delay={0.3}
                        onClick={() => onNavigate("/students")}
                    />
                    <StatCard
                        label={
                            <span className="inline-flex items-center gap-1">
                                Monthly Earnings
                                <Tooltip
                                    label="Paid: already disbursed to you. Pending: earned this month but not yet paid out — becomes withdrawable once the batch is eligible."
                                    multiline
                                    w={220}
                                    withArrow
                                >
                                    <IconInfoCircle size={13} className="text-[var(--text-muted)] cursor-help" />
                                </Tooltip>
                            </span>
                        }
                        value={`${formatCurrencyCompact(thisMonthPaid)} / ${formatCurrencyCompact(thisMonthPending)}`}
                        hint="Paid / Pending"
                        icon={<CreditCard size={20} />}
                        delay={0.4}
                        onClick={() => onNavigate("/earnings")}
                    />
                </section>

                <section className="grid gap-6 xl:grid-cols-2">
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.2 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm flex flex-col h-[420px]"
                    >
                        <div className="mb-6 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <CalendarDays
                                    size={18}
                                    className="text-sky-600 dark:text-sky-400"
                                />{" "}
                                Upcoming Queue
                            </h2>
                            <button
                                onClick={() => onNavigate("/schedule")}
                                className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors"
                            >
                                View all
                            </button>
                        </div>

                        <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar">
                            {upcoming.map((item, i) => {
                                const status = getClassStatus(item, now);
                                const isCurrent = status === "CURRENT";
                                return (
                                    <div
                                        key={item.id}
                                        className={`flex items-center justify-between p-4 rounded-lg border transition-colors ${isCurrent ? "bg-sky-50 dark:bg-sky-900/10 border-sky-200 dark:border-sky-800" : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800"}`}
                                    >
                                        <div className="flex items-center gap-4 min-w-0 flex-1">
                                            <div
                                                className={`text-center w-12 shrink-0 border-r pr-4 ${isCurrent ? "border-sky-200 dark:border-sky-800" : "border-slate-200 dark:border-slate-700"}`}
                                            >
                                                <span
                                                    className={`text-xs font-semibold uppercase block ${isCurrent ? "text-sky-600 dark:text-sky-400" : "text-slate-500"}`}
                                                >
                                                    {new Date(
                                                        item.scheduledFor,
                                                    ).toLocaleString(
                                                        "default",
                                                        { month: "short" },
                                                    )}
                                                </span>
                                                <span
                                                    className={`text-xl font-bold ${isCurrent ? "text-sky-700 dark:text-sky-300" : "text-slate-900 dark:text-white"}`}
                                                >
                                                    {new Date(
                                                        item.scheduledFor,
                                                    ).getDate() || "-"}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-medium text-sm text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                                                    <span className="truncate">
                                                        {item.subject ? `${item.subject} - ${item.title}` : item.title}
                                                    </span>
                                                    {isCurrent && (
                                                        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] uppercase font-bold tracking-wider shrink-0">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>{" "}
                                                            LIVE
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                                                    <CalendarDays
                                                        size={12}
                                                        className="ml-1"
                                                    />{" "}
                                                    {(item as any).startTime ||
                                                        new Date(
                                                            item.scheduledFor,
                                                        ).toLocaleTimeString(
                                                            [],
                                                            {
                                                                hour: "2-digit",
                                                                minute: "2-digit",
                                                            },
                                                        )}
                                                </p>
                                            </div>
                                        </div>
                                        {isCurrent ? (
                                            <button
                                                onClick={() =>
                                                    onJoin(
                                                        item.classId || item.id,
                                                        item.title,
                                                    )
                                                }
                                                className="px-4 py-2 text-sm font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white shadow-md shadow-sky-500/20 active:scale-95 transition-all flex items-center gap-1.5"
                                            >
                                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                                                Join Room
                                            </button>
                                        ) : item.status === "COMPLETED" ? (
                                            <Link
                                                href={`/recordings/${item.classId || item.id}`}
                                                className="px-4 py-2 text-sm font-semibold rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                                            >
                                                Watch Recording
                                            </Link>
                                        ) : (
                                            <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 cursor-default">
                                                {status === "COMPLETED"
                                                    ? "Ended"
                                                    : "Scheduled"}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            {upcoming.length === 0 && (
                                <div className="flex-1 flex flex-col items-center justify-center py-10">
                                    <CalendarDays
                                        size={24}
                                        className="text-slate-300 dark:text-slate-700 mb-3"
                                    />
                                    <p className="text-slate-500 text-sm font-medium">
                                        No active sessions
                                    </p>
                                </div>
                            )}
                        </div>
                    </motion.div>

                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.3 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm flex flex-col h-[420px]"
                    >
                        <div className="mb-6 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <Star
                                    size={18}
                                    className="text-sky-600 dark:text-sky-400"
                                />{" "}
                                Top Performers
                            </h2>
                            <button
                                onClick={() => onNavigate("/students")}
                                className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors"
                            >
                                Class List
                            </button>
                        </div>

                        <div className="space-y-3 overflow-y-auto no-scrollbar">
                            {students.slice(0, 5).map((student, i) => (
                                <div
                                    key={student.id}
                                    className="flex items-center justify-between p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-400 flex items-center justify-center font-bold text-sm">
                                            {(student.name || "S")[0]}
                                        </div>
                                        <div>
                                            <p className="font-medium text-sm text-slate-900 dark:text-white">
                                                {student.name}
                                            </p>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                {student.examsCompleted} tests
                                                completed
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                            {student.avgScore}%
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            Average
                                        </p>
                                    </div>
                                </div>
                            ))}
                            {students.length === 0 && (
                                <div className="flex-1 flex flex-col items-center justify-center py-10">
                                    <Users
                                        size={24}
                                        className="text-slate-300 dark:text-slate-700 mb-3"
                                    />
                                    <p className="text-slate-500 text-sm font-medium">
                                        No students enrolled
                                    </p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </section>

                <section className="grid gap-6 xl:grid-cols-2">
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.4 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm"
                    >
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">
                            Classes - last 14 days
                        </h2>
                        <TrendChart
                            data={classesTrend}
                            dataKey="date"
                            series={[{ name: "classes", color: "ocean.6" }]}
                            h={220}
                        />
                    </motion.div>

                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.5 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm"
                    >
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-4">
                            Earnings - last 6 months
                        </h2>
                        <CompareChart
                            data={earningsTrend}
                            dataKey="month"
                            series={[{ name: "earnings", color: "teal.6" }]}
                            h={220}
                            valueFormatter={(v) => formatCurrencyCompact(v)}
                        />
                    </motion.div>
                </section>
                </div>
            </div>
        </PageTransition>
    );
}
