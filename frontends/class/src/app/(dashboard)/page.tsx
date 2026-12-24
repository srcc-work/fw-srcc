"use client";
import { QuickActions } from "@/components/workflow/Workflows";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch, supabase } from "@/lib/portal";
import { GettingStarted } from "@/components/workspace/GettingStarted";
import { LatestNotices } from "@/components/workspace/NoticeBoard";
import { Panel } from "@/components/ui/Panel";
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
const fetchFeePlans = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/fee-plans", data.session.access_token);
    return res.feePlans || [];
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
    const { data: feePlans } = useSWR("/student/fee-plans", fetchFeePlans);

    if (attError) return <ApiErrorState onRetry={() => attMutate()} />;
    if (batchesError) return <ApiErrorState onRetry={() => batchesMutate()} />;

    // Same source as the Fees page, so both always show the same amount.
    const dues = (feePlans || [])
        .filter((p: any) => p.status !== "CANCELLED")
        .flatMap((p: any) => p.installments)
        .filter((i: any) => i.status !== "PAID")
        .sort((a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const duesTotal = dues.reduce((sum: number, i: any) => sum + Number(i.amount || 0), 0);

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
    const isDone = (e: any) => submittedExamIds.has(e.id) || e.status === "COMPLETED";
    const pendingExams = exams.filter(
        (e: any) => !isDone(e),
    );
    const nextPendingExam = [...pendingExams].sort((a: any, b: any) => {
        const at = a.startTime ? new Date(a.startTime).getTime() : Infinity;
        const bt = b.startTime ? new Date(b.startTime).getTime() : Infinity;
        return at - bt;
    })[0];

    // Share of the tests available to the student that they have finished, per subject.
    const subjectProgress = activeSubjects.slice(0, 5).map((subject) => {
        const subjectExams = exams.filter((e: any) => e.subject === subject);
        const done = subjectExams.filter(isDone).length;
        const pct = subjectExams.length ? Math.round((done / subjectExams.length) * 100) : 0;
        return { subject, done, total: subjectExams.length, pct };
    });

    const firstName = (fullName || "").split(" ")[0];

    const focusItem = nextSessionItem || null;
    const laterToday = [...upcoming]
        .filter((c) => c.id !== focusItem?.id)
        .sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());
    const focusLive = !!focusItem && getClassStatus(focusItem, now) === "CURRENT";

    return (
        <PageTransition>
            <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 sm:p-6">
                <FocusClass
                    name={firstName}
                    note={[primaryBatch && `${primaryBatch.name}${primaryBatch.sectionName ? ` ${primaryBatch.sectionName}` : ""}`, `${classesThisWeek} class${classesThisWeek === 1 ? "" : "es"} this week`].filter(Boolean).join(", ")}
                    item={focusItem}
                    isLive={focusLive}
                    now={now}
                    onJoin={onJoin}
                    onOpenTeacher={setSelectedTeacherId}
                />

                <QuickActions />
                <GettingStarted />

                <ProgressRibbon
                    streak={currentStreak}
                    weekDots={weekDots}
                    attendancePct={attendanceData?.classesTracked ? attendanceData.overallPercentage : null}
                    attendanceSessions={attendanceData?.classesTracked || 0}
                    pendingExercises={pendingExams.length}
                    nextExerciseTitle={nextPendingExam?.title}
                    activeSubjects={activeSubjects}
                />

                <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                    <div className="flex min-w-0 flex-col gap-6">
                        <DayAgenda items={laterToday} onJoin={onJoin} isLive={(c) => getClassStatus(c, now) === "CURRENT"} />
                        <PracticeLedger rows={subjectProgress} />
                    </div>
                    <div className="flex min-w-0 flex-col gap-6">
                        <LatestNotices />
                        <FeeLine total={duesTotal} count={dues.length} next={dues[0]} loading={!feePlans} />
                        <ResultsList
                            rows={submissions.slice(0, 5).map((s: any) => ({
                                id: s.id,
                                title: s.title || "Untitled test",
                                context: [s.courseTitle, s.category].filter(Boolean).join(" · ") || "Test",
                                score: s.score ?? 0,
                                maxScore: s.maxScore ?? 100,
                            }))}
                        />
                        <Panel title="Stuck on something?" href="/doubts" linkLabel="Ask a doubt"><p className="text-sm text-slate-600 dark:text-slate-300">Send your question to your teacher and get the answer here.</p></Panel>
                    </div>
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
