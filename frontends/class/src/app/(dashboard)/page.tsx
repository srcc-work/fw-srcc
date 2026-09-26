"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { PageTransition, getClassStatus } from "@/modules/student/components";
import { TeacherProfileModal } from "@/components/TeacherProfileModal";
import { ApiErrorState } from "@/components/ApiErrorState";
import { ProgressRibbon } from "./_home/ProgressRibbon";
import { FocusClass } from "./_home/FocusClass";
import { DayAgenda } from "./_home/DayAgenda";
import { FeeLine, PracticeLedger, ResultsList } from "./_home/SideRail";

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

export default function Dashboard() {
    const { classes, submissions, exams, onJoin, session, user, fullName } = useStudent();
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

    const firstName = (fullName || user?.email?.split("@")[0] || "there").split(" ")[0];
    const todayLabel = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
    });

    const focusItem = nextSessionItem || null;
    const laterToday = [...upcoming]
        .filter((c) => c.id !== focusItem?.id)
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());
    const focusLive = !!focusItem && getClassStatus(focusItem, now) === "CURRENT";
    const greetingHour = new Date().getHours();
    const greeting = greetingHour < 12 ? "Good morning" : greetingHour < 17 ? "Good afternoon" : "Good evening";

    return (
        <PageTransition>
            <div className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-8 space-y-6">
                <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{todayLabel}</p>
                        <h1 className="text-2xl font-bold text-[#11224E] dark:text-white">
                            {greeting}, {firstName}
                        </h1>
                    </div>
                    <p className="text-sm text-slate-500">
                        {primaryBatch ? `${primaryBatch.name}${primaryBatch.sectionName ? ` ${primaryBatch.sectionName}` : ""} · ` : ""}
                        <span className="font-mono">{shortId(user?.id)}</span>
                        {" · "}
                        {classesThisWeek} class{classesThisWeek === 1 ? "" : "es"} this week
                    </p>
                </header>

                <ProgressRibbon
                    streak={currentStreak}
                    weekDots={weekDots}
                    attendancePct={attendanceData?.classesTracked ? attendanceData.overallPercentage : null}
                    attendanceSessions={attendanceData?.classesTracked || 0}
                    pendingExercises={pendingExams.length}
                    nextExerciseTitle={nextPendingExam?.title}
                    activeSubjects={activeSubjects}
                />

                <div className="grid gap-8 lg:grid-cols-12">
                    <div className="lg:col-span-7 space-y-8">
                        <FocusClass
                            item={focusItem}
                            isLive={focusLive}
                            now={now}
                            onJoin={onJoin}
                            onOpenTeacher={setSelectedTeacherId}
                        />
                        <DayAgenda
                            items={laterToday}
                            onJoin={onJoin}
                            isLive={(c) => getClassStatus(c, now) === "CURRENT"}
                        />
                    </div>

                    <aside className="lg:col-span-5 space-y-6">
                        <FeeLine pendingTotal={pendingTotal} pendingCount={pendingPayments.length} />
                        <PracticeLedger rows={subjectProgress} />
                        <ResultsList
                            rows={submissions.slice(0, 5).map((s: any) => ({
                                id: s.id,
                                title: s.title || "Untitled assessment",
                                context: [s.courseTitle, s.category].filter(Boolean).join(" · ") || "Exercise",
                                score: s.score ?? 0,
                                maxScore: s.maxScore ?? 100,
                            }))}
                        />
                        <p className="text-xs text-slate-500">
                            Stuck on something?{" "}
                            <Link href="/doubts" className="font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                                Ask a doubt
                            </Link>
                        </p>
                    </aside>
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
