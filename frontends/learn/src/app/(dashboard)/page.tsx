"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    IconTrophy,
    IconUser,
    IconStar,
    IconVideo,
    IconBooks,
    IconCalendarTime,
    IconClipboardList,
    IconUsersGroup,
} from "@tabler/icons-react";
import { motion } from "motion/react";
import { Alert, Button, Progress, Text, Badge, ThemeIcon } from "@mantine/core";
import useSWR from "swr";
import { IconFlame, IconTargetArrow, IconArrowRight, IconClockHour4 } from "@tabler/icons-react";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import {
    PageTransition,
    getClassStatus,
    cardVariants,
} from "@/modules/student/components";
import { TeacherProfileModal } from "@/components/TeacherProfileModal";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";
import { StatCard } from "@/components/ui/StatCard";
import { TrendChart } from "@/components/charts/TrendChart";
import { RecordingThumb } from "@/components/ui/RecordingThumb";
import { ApiErrorState } from "@/components/ApiErrorState";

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
const fetchParentConnectStatus = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return null;
    return apiFetch("/student/parent-connect/status", data.session.access_token);
};

const BookOpen = (p: any) => <IconBooks {...p} />;
const CalendarDays = (p: any) => <IconCalendarTime {...p} />;
const FileText = (p: any) => <IconClipboardList {...p} />;
const Trophy = (p: any) => <IconTrophy {...p} />;
const User = (p: any) => <IconUser {...p} />;
const Star = (p: any) => <IconStar {...p} />;
const Video = (p: any) => <IconVideo {...p} />;

export default function Dashboard() {
    const { classes, submissions, exams, onJoin, session, trialStatus, user } = useStudent();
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
    const { data: parentConnectData, error: pcError, mutate: pcMutate } = useSWR("/student/parent-connect/status", fetchParentConnectStatus);

    if (attError) return <ApiErrorState onRetry={() => attMutate()} />;
    if (batchesError) return <ApiErrorState onRetry={() => batchesMutate()} />;
    if (pcError) return <ApiErrorState onRetry={() => pcMutate()} />;

    const showParentConnectPrompt = parentConnectData?.success && !parentConnectData.connected;

    const upcoming = classes.filter((item) => {
        const status = getClassStatus(item, now);
        return status === "CURRENT" || status === "SCHEDULED";
    });

    const completedCount = classes.filter(
        (item) => item.status === "COMPLETED",
    ).length;
    const avgScore = submissions.length
        ? Math.round(
              submissions.reduce((sum, item) => sum + item.score, 0) /
                  submissions.length,
          )
        : 0;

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

    // A paid bundle purchase auto-creates a draft batch immediately, but it
    // stays unapproved until an admin finalizes teacher/schedule assignment
    // — without this, a student who just paid sees nothing acknowledging the
    // payment went through, and no indication anything is happening.
    const pendingApprovalBatches = (batchesData || []).filter(
        (b: any) => !b.isDemo && b.approved === false,
    );

    // Top 3 most recently finished, renewable (non-demo, not already
    // requested/approved) batches — sorted by endDate so the most recently
    // wrapped-up course surfaces first, not just insertion order.
    const renewableBatches = [...(batchesData || [])]
        .filter((b: any) => !b.isDemo && b.isCompleted && b.renewalStatus === "none")
        .sort((a: any, b: any) => new Date(b.endDate || b.startDate || 0).getTime() - new Date(a.endDate || a.startDate || 0).getTime())
        .slice(0, 3);

    // Real day-streak: consecutive calendar days (walking back from today)
    // with at least one COMPLETED class — not a fabricated counter.
    const currentStreak = (() => {
        const completedDays = new Set(
            classes
                .filter((c) => c.status === "COMPLETED")
                .map((c) => new Date(c.scheduledFor).toDateString()),
        );
        let streak = 0;
        const cursor = new Date();
        while (completedDays.has(cursor.toDateString())) {
            streak++;
            cursor.setDate(cursor.getDate() - 1);
        }
        return streak;
    })();

    // Real improvement delta: average of the most recent half of graded
    // submissions vs. the earlier half, so the trend badge reflects actual
    // score movement instead of an invented percentage.
    const scoreImprovement = (() => {
        const sorted = [...submissions].sort(
            (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime(),
        );
        if (sorted.length < 2) return null;
        const mid = Math.floor(sorted.length / 2);
        const earlier = sorted.slice(0, mid);
        const recent = sorted.slice(mid);
        const avg = (arr: typeof sorted) =>
            arr.reduce((s, x) => s + (x.score || 0), 0) / arr.length;
        return Math.round(avg(recent) - avg(earlier));
    })();

    const submittedExamIds = new Set(submissions.map((s: any) => s.examId || s.id));
    const pendingExams = exams.filter(
        (e: any) => e.isPublished && !submittedExamIds.has(e.id),
    );

    const recentRecording = [...classes]
        .filter((c) => c.status === "COMPLETED" && (c as any).recordingUrl)
        .sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime())[0];

    // Recent Attempts — real score-over-time for the last 8 graded
    // submissions, matching the mockup's "Recent Attempts" trend chart.
    const recentAttemptsTrend = [...submissions]
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime())
        .slice(-8)
        .map((s) => ({
            date: new Date(s.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
            score: s.score || 0,
        }));

    const firstName = (user?.user_metadata?.full_name || user?.email || "there").split(" ")[0];
    const todayLabel = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    return (
        <PageTransition>
            <div className="relative flex-1 overflow-y-auto no-scrollbar">
                <GradientMesh variant="subtle" />
            <div className="relative z-10 space-y-6 py-6 px-4 md:px-8 max-w-[1400px] mx-auto w-full">
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                >
                    <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                        Welcome back, {firstName}
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        You have {classesThisWeek} class{classesThisWeek === 1 ? "" : "es"} scheduled this week. Stay focused!
                    </p>
                </motion.div>

                {pendingApprovalBatches.length > 0 && (
                    <Alert
                        icon={<IconClockHour4 size={22} />}
                        color="yellow"
                        variant="light"
                        radius="md"
                        title="Payment received - your batch is being finalized"
                    >
                        We&apos;ve received your payment for{" "}
                        {pendingApprovalBatches.map((b: any) => b.subject).join(", ")}. Our
                        team is finalizing your teacher and schedule assignment, and
                        you&apos;ll be notified the moment it&apos;s ready to start.
                    </Alert>
                )}

                {renewableBatches.length > 0 && (
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.05 }}
                        className="rounded-xl p-5 shadow-sm border border-teal-200 dark:border-teal-900/50 bg-gradient-to-r from-teal-50 to-white dark:from-teal-950/30 dark:to-slate-900 flex items-center justify-between gap-4 flex-wrap"
                    >
                        <div className="flex items-center gap-4 min-w-0">
                            <ThemeIcon size={44} radius="xl" color="teal" variant="light">
                                <IconTrophy size={22} />
                            </ThemeIcon>
                            <div className="min-w-0">
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">
                                    {renewableBatches.length === 1
                                        ? `Your batch "${renewableBatches[0].name}" has been completed!`
                                        : `${renewableBatches.length} of your batches have been completed!`}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Keep the momentum going — renew to continue with the same teacher and schedule.
                                </p>
                            </div>
                        </div>
                        <Button
                            component={Link}
                            href={`/renew/${renewableBatches[0].id}`}
                            variant="filled"
                            color="teal"
                            radius="md"
                            size="sm"
                            rightSection={<IconArrowRight size={16} />}
                        >
                            Renew now
                        </Button>
                    </motion.div>
                )}

                {showParentConnectPrompt && (
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.05 }}
                        className="rounded-xl p-5 shadow-sm border border-sky-200 dark:border-sky-900/50 bg-gradient-to-r from-sky-50 to-white dark:from-sky-950/30 dark:to-slate-900 flex items-center justify-between gap-4 flex-wrap"
                    >
                        <div className="flex items-center gap-4 min-w-0">
                            <ThemeIcon size={44} radius="xl" color="ocean" variant="light">
                                <IconUsersGroup size={22} />
                            </ThemeIcon>
                            <div className="min-w-0">
                                <p className="font-semibold text-sm text-slate-900 dark:text-white">
                                    Connect a parent to your account
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    Let them track your progress and results - share a QR code or link, it only takes a minute.
                                </p>
                            </div>
                        </div>
                        <Button
                            component={Link}
                            href="/profile?tab=parental-control"
                            variant="filled"
                            color="ocean"
                            radius="md"
                            size="sm"
                            rightSection={<IconArrowRight size={16} />}
                        >
                            Connect now
                        </Button>
                    </motion.div>
                )}

                <section className="grid gap-6 sm:grid-cols-3">
                    <StatCard
                        label="Classes This Week"
                        value={classesThisWeek}
                        hint="Scheduled sessions"
                        icon={<CalendarDays size={20} />}
                        delay={0.1}
                    />
                    <StatCard
                        label="Attendance"
                        value={attendanceData?.classesTracked ? `${attendanceData.overallPercentage}%` : "-"}
                        hint={attendanceData?.classesTracked ? `Across ${attendanceData.classesTracked} classes` : "No data yet"}
                        icon={<Video size={20} />}
                        delay={0.2}
                    />
                    <StatCard
                        label="Active Subjects"
                        value={activeSubjects.length}
                        hint={activeSubjects.slice(0, 3).join(", ") || "None yet"}
                        icon={<BookOpen size={20} />}
                        delay={0.3}
                    />
                </section>

                {trialStatus && !trialStatus.hasActiveCourse && (
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.15 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm"
                    >
                        <div className="flex items-center justify-between mb-2">
                            <Text size="sm" fw={600} className="text-slate-900 dark:text-white">
                                Free demo trials
                            </Text>
                            <Text size="sm" c="dimmed">
                                {trialStatus.demoTrialsUsed} of {trialStatus.demoTrialLimit} used
                            </Text>
                        </div>
                        <Progress
                            value={Math.min(
                                100,
                                (trialStatus.demoTrialsUsed / trialStatus.demoTrialLimit) * 100,
                            )}
                            color={
                                trialStatus.demoTrialsUsed >= trialStatus.demoTrialLimit
                                    ? "red"
                                    : "ocean"
                            }
                            radius="xl"
                            size="md"
                        />
                        {trialStatus.demoTrialsUsed >= trialStatus.demoTrialLimit && (
                            <Text size="xs" c="dimmed" mt={6}>
                                You&apos;ve used all your free demos - choose a course to keep learning.
                            </Text>
                        )}
                    </motion.div>
                )}

                <section className="grid gap-6 lg:grid-cols-2">
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.2 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 shadow-sm flex flex-col h-[380px] sm:h-[420px]"
                    >
                        <div className="mb-6 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <CalendarDays
                                    size={18}
                                    className="text-sky-600 dark:text-sky-400"
                                />{" "}
                                Upcoming Classes
                            </h2>
                            <Link href="/schedule">
                                <button className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors">
                                    View Calendar
                                </button>
                            </Link>
                        </div>

                        <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar min-h-0 pr-1">
                            {upcoming.map((item, i) => {
                                const status = getClassStatus(item, now);
                                const isCurrent = status === "CURRENT";
                                const isCompleted = status === "COMPLETED";
                                return (
                                    <div
                                        key={item.id}
                                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border transition-colors ${isCurrent ? "bg-sky-50 dark:bg-sky-900/10 border-sky-200 dark:border-sky-800" : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800"}`}
                                    >
                                        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1 w-full sm:w-auto">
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
                                            <div className="min-w-0 flex-1">
                                                <p className="font-medium text-sm text-slate-900 dark:text-white flex items-center gap-2 min-w-0 flex-wrap">
                                                    <span className="line-clamp-2 break-words">
                                                        {item.subject ? `${item.subject} - ${item.title}` : item.title}
                                                    </span>
                                                    {isCurrent && (
                                                        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] uppercase font-bold tracking-wider shrink-0">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>{" "}
                                                            LIVE
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1 flex-wrap">
                                                    {item.teacherName && (
                                                        <span
                                                            className="flex items-center gap-1 cursor-pointer hover:text-sky-600 transition-colors"
                                                            onClick={() =>
                                                                setSelectedTeacherId(
                                                                    (
                                                                        item as any
                                                                    ).teacherId,
                                                                )
                                                            }
                                                        >
                                                            <User size={10} />{" "}
                                                            {item.teacherName}{" "}
                                                            <span className="opacity-60 font-mono">[{shortId((item as any).teacherId)}]</span>
                                                        </span>
                                                    )}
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
                                        <div className="w-full sm:w-auto flex sm:block justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100 dark:border-slate-800">
                                            {isCurrent ? (
                                                <Button
                                                    onClick={() =>
                                                        onJoin(
                                                            item.classId || item.id,
                                                        )
                                                    }
                                                    variant="filled"
                                                    color="ocean"
                                                    size="sm"
                                                    radius="md"
                                                    fullWidth
                                                    className="sm:w-auto"
                                                    leftSection={
                                                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                                                    }
                                                >
                                                    Join Room
                                                </Button>
                                            ) : isCompleted ? (
                                                <Button
                                                    component={Link}
                                                    href={`/recordings/${item.classId || item.id}`}
                                                    variant="filled"
                                                    color="dark"
                                                    size="sm"
                                                    radius="md"
                                                    fullWidth
                                                    className="sm:w-auto"
                                                >
                                                    Watch Recording
                                                </Button>
                                            ) : (
                                                <button
                                                    disabled
                                                    className="w-full sm:w-auto px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shadow-sm border border-slate-200 dark:border-slate-700 cursor-not-allowed"
                                                >
                                                    {isCompleted
                                                        ? "Ended"
                                                        : "Scheduled"}
                                                </button>
                                            )}
                                        </div>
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
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-6 shadow-sm flex flex-col h-[380px] sm:h-[420px]"
                    >
                        <div className="mb-6 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                <Star
                                    size={18}
                                    className="text-sky-600 dark:text-sky-400"
                                />{" "}
                                Exam History
                            </h2>
                            <Link href="/exercises">
                                <button className="px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg transition-colors">
                                    View all
                                </button>
                            </Link>
                        </div>

                        <div className="space-y-3 flex-1 overflow-y-auto no-scrollbar min-h-0 pr-1">
                            {submissions.slice(0, 5).map((sub, i) => (
                                <div
                                    key={sub.id}
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800"
                                >
                                    <div className="min-w-0 flex-1 sm:pr-4">
                                        <p className="font-medium text-sm text-slate-900 dark:text-white line-clamp-2 break-words">
                                            {sub.title || "Untitled Assessment"}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1 flex-wrap">
                                            <BookOpen size={14} />{" "}
                                            {sub.courseTitle || "Course"} • {sub.category}
                                        </p>
                                    </div>
                                    <div className="text-left sm:text-right shrink-0 pt-1 sm:pt-0 border-t sm:border-0 border-slate-100 dark:border-slate-800/50 flex sm:block items-center justify-between">
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                            {sub.score ?? 0}
                                            <span className="text-xs text-slate-500 font-normal">
                                                /{sub.maxScore ?? 100}
                                            </span>
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            Graded
                                        </p>
                                    </div>
                                </div>
                            ))}
                            {submissions.length === 0 && (
                                <div className="flex-1 flex flex-col items-center justify-center py-10">
                                    <FileText
                                        size={24}
                                        className="text-slate-300 dark:text-slate-700 mb-3"
                                    />
                                    <p className="text-slate-500 text-sm font-medium">
                                        No tests completed
                                    </p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                </section>

                <section className="grid gap-6 lg:grid-cols-2">
                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.4 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between overflow-hidden relative"
                        style={{ background: "linear-gradient(135deg, var(--mantine-color-ocean-8), var(--mantine-color-ocean-6))" }}
                    >
                        <div>
                            <ThemeIcon size={40} radius="xl" color="white" variant="light" mb="md">
                                <IconTargetArrow size={22} color="white" />
                            </ThemeIcon>
                            <h2 className="text-xl font-bold text-white mb-1">Ready for the Exam?</h2>
                            <p className="text-sm text-sky-100 mb-4">
                                {pendingExams.length > 0
                                    ? `You have ${pendingExams.length} exercise${pendingExams.length === 1 ? "" : "s"} waiting - practice now to stay ahead.`
                                    : "You're all caught up - no pending exercises right now."}
                            </p>
                        </div>
                        <Button
                            component={Link}
                            href="/exercises"
                            variant="white"
                            color="ocean"
                            radius="md"
                            w="fit-content"
                        >
                            {pendingExams.length > 0 ? "Take Practice Test" : "Browse Exercises"}
                        </Button>
                    </motion.div>

                    <motion.div
                        variants={cardVariants}
                        initial="hidden"
                        animate="visible"
                        transition={{ delay: 0.5 }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden"
                    >
                        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 p-5 pb-3">
                            Recent Recording
                        </h2>
                        {recentRecording ? (
                            <div
                                onClick={() => router.push(`/recordings/${recentRecording.id}`)}
                                className="mx-5 mb-5 cursor-pointer group"
                            >
                                <div className="relative aspect-video rounded-xl overflow-hidden mb-3">
                                    <RecordingThumb accent="ocean" seed={recentRecording.id} />
                                </div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-1 group-hover:text-sky-600 transition-colors">
                                    {recentRecording.title}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {new Date(recentRecording.scheduledFor).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                                </p>
                            </div>
                        ) : (
                            <div className="p-8 flex flex-col items-center justify-center text-center">
                                <Video className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3" />
                                <p className="text-slate-500 text-sm">No recordings yet.</p>
                            </div>
                        )}
                    </motion.div>
                </section>

                <motion.div
                    variants={cardVariants}
                    initial="hidden"
                    animate="visible"
                    transition={{ delay: 0.6 }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm"
                >
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                            Learning Progress
                        </h2>
                        {scoreImprovement !== null && (
                            <Badge
                                color={scoreImprovement >= 0 ? "teal" : "red"}
                                variant="light"
                                leftSection={<IconFlame size={12} />}
                            >
                                {scoreImprovement >= 0 ? "+" : ""}
                                {scoreImprovement}% improvement
                            </Badge>
                        )}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3 mb-6">
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-center">
                            <p className="text-2xl font-bold text-slate-900 dark:text-white">{currentStreak}</p>
                            <p className="text-xs text-slate-500 mt-1">Current Streak (days)</p>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-center">
                            <p className="text-2xl font-bold text-slate-900 dark:text-white">{avgScore}%</p>
                            <p className="text-xs text-slate-500 mt-1">Average Score</p>
                        </div>
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-center">
                            <p className="text-2xl font-bold text-slate-900 dark:text-white">{completedCount}</p>
                            <p className="text-xs text-slate-500 mt-1">Classes Attended</p>
                        </div>
                    </div>
                    {recentAttemptsTrend.length > 1 ? (
                        <TrendChart
                            data={recentAttemptsTrend}
                            dataKey="date"
                            series={[{ name: "score", color: "ocean.6" }]}
                            h={180}
                        />
                    ) : (
                        <p className="text-sm text-slate-400 text-center py-6">
                            Complete a few more exercises to see your score trend.
                        </p>
                    )}
                </motion.div>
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
