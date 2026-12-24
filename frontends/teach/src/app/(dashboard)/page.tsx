"use client";
import { QuickActions } from "@/components/workflow/Workflows";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition, formatCurrencyCompact, getClassStatus } from "@/modules/teacher/components";
import { CalendarTime, CheckCircle1, DoubleCheckMark, FileTextMultiple, Pencil1, UserMultiple4, Wallet2 } from "@tailgrids/icons";
import { NextClassHero } from "./components/NextClassHero";
import { MetricRibbon } from "@/components/ui/MetricRibbon";
import { GettingStarted } from "@/components/workspace/GettingStarted";
import { LatestNotices } from "@/components/workspace/NoticeBoard";
import { Panel, TodoList } from "@/components/ui/Panel";
import { Chip } from "@/components/ui/Chip";
import { useTeacherData } from "@/hooks/useTeacherApi";
import { fmtDate, isoToday } from "@/lib/format";
import { AgendaSpine, type AgendaEntry } from "./components/AgendaSpine";
import { StandoutsList } from "./components/StandoutsList";
import { MomentumPanel } from "./components/MomentumPanel";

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

export default function Dashboard() {
    const { classes, students, earnings, onJoin, user, fullName } = useTeacher();
    const { data: waiting } = useTeacherData<any>("/teacher/attention");
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 10000);
        return () => clearInterval(timer);
    }, []);

    const todayStr = new Date(now).toDateString();
    const withStatus = classes
        .map((item) => ({ item, status: getClassStatus(item, now) }))
        .sort((a, b) => new Date(a.item.scheduledFor).getTime() - new Date(b.item.scheduledFor).getTime());

    const upcoming = withStatus.filter((e) => e.status === "CURRENT" || e.status === "SCHEDULED");
    const focusEntry = upcoming.find((e) => e.status === "CURRENT") ?? upcoming[0] ?? null;

    // Agenda: everything still ahead, plus today's finished sessions for context.
    const agenda: AgendaEntry[] = withStatus
        .filter(
            (e) =>
                e.status === "CURRENT" ||
                e.status === "SCHEDULED" ||
                (e.item.status === "COMPLETED" && new Date(e.item.scheduledFor).toDateString() === todayStr),
        )
        .slice(0, 12);

    const completedCount = classes.filter((c) => c.status === "COMPLETED").length;
    const classesToday = classes.filter((c) => new Date(c.scheduledFor).toDateString() === todayStr).length;

    const startOfWeek = new Date(now);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const completedThisWeek = classes.filter(
        (c) => c.status === "COMPLETED" && new Date(c.scheduledFor) >= startOfWeek,
    ).length;

    const thisMonth = new Date(now).getMonth();
    const monthEntries = earnings.filter((e) => { const d = new Date(e.date); return d.getMonth() === thisMonth && d.getFullYear() === new Date(now).getFullYear(); });
    const thisMonthPaid = monthEntries.filter((e) => e.status === "PAID").reduce((sum, e) => sum + e.amount, 0);
    const thisMonthPending = monthEntries.filter((e) => e.status !== "PAID").reduce((sum, e) => sum + e.amount, 0);

    // Classes over the last 14 days, bucketed by day.
    const classesTrend = (() => {
        const days: { date: string; classes: number }[] = [];
        for (let i = 13; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(d.getDate() - i);
            const key = d.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
            const count = classes.filter((c) => new Date(c.scheduledFor).toDateString() === d.toDateString()).length;
            days.push({ date: key, classes: count });
        }
        return days;
    })();

    // Earnings over the last 6 months, bucketed by month.
    const earningsTrend = (() => {
        const months: { month: string; earnings: number }[] = [];
        const today = new Date(now);
        for (let i = 5; i >= 0; i--) {
            const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
            const key = d.toLocaleDateString("en-IN", { month: "short" });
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

    const firstName = (fullName || user?.user_metadata?.full_name || "").split(" ")[0];

    return (
        <PageTransition>
            <div className="flex-1">
                <div className="space-y-6 py-6 px-4 md:px-6 max-w-[1280px] mx-auto w-full">
                    <NextClassHero
                        firstName={firstName}
                        focus={focusEntry?.item ?? null}
                        isLive={focusEntry?.status === "CURRENT"}
                        now={now}
                        onJoin={onJoin}
                        onExport={() => downloadDashboardReport(classes, earnings, students)}
                        exportDisabled={earnings.length === 0 && classes.length === 0}
                    />

                    <QuickActions />
                    <GettingStarted />

                    <MetricRibbon
                        metrics={[
                            {
                                key: "upcoming",
                                icon: <CalendarTime />,
                                label: "Upcoming",
                                value: upcoming.length,
                                hint: classesToday > 0 ? `${classesToday} today` : "Pending sessions",
                                href: "/schedule",
                            },
                            {
                                key: "completed",
                                icon: <CheckCircle1 />,
                                label: "Completed",
                                value: completedCount,
                                hint: completedThisWeek > 0 ? `${completedThisWeek} this week` : "Classes taught",
                                href: "/recordings",
                            },
                            {
                                key: "students",
                                icon: <UserMultiple4 />,
                                label: "Students",
                                value: students.length,
                                hint: "Active learners",
                                href: "/students",
                            },
                            {
                                key: "earnings",
                                icon: <Wallet2 />,
                                label: "Earned this month",
                                value: formatCurrencyCompact(thisMonthPaid),
                                hint: `${formatCurrencyCompact(thisMonthPending)} pending`,
                                title: "Paid: already disbursed to you. Pending: earned this month but not yet paid out.",
                                href: "/earnings",
                            },
                        ]}
                    />

                    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                        <div className="flex min-w-0 flex-col gap-6">
                            <LatestNotices />
                            <Panel title="Your classes" href="/schedule" linkLabel="Full schedule">
                                <AgendaSpine entries={agenda} onJoin={onJoin} now={now} />
                            </Panel>
                            <Panel title="Your activity">
                                <MomentumPanel classesTrend={classesTrend} earningsTrend={earningsTrend} />
                            </Panel>
                        </div>
                        <div className="flex min-w-0 flex-col gap-6">
                            <Panel title="Waiting for you">
                                {waiting ? <TodoList clear="Nothing is waiting for you." items={[
                                    { label: "Classes without attendance", count: waiting.attention.attendance, href: "/attendance", icon: <DoubleCheckMark />, urgent: true },
                                    { label: "Doubts to answer", count: waiting.attention.doubts, href: "/doubts", icon: <FileTextMultiple /> },
                                    { label: "Homework to check", count: waiting.attention.toGrade, href: "/schedule", icon: <Pencil1 /> },
                                ]} /> : <p className="py-4 text-sm text-slate-500 dark:text-slate-400">Loading...</p>}
                            </Panel>
                            <Panel title="Teaching plan" href="/planner" linkLabel="Open planner">
                                {!waiting?.plans.length ? <p className="text-sm text-slate-500 dark:text-slate-400">No open plans. Add what you will teach next in the planner.</p> : (
                                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {waiting.plans.map((p: any) => (
                                            <li key={p.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                                <div className="min-w-0"><p className="truncate text-sm font-semibold">{p.title}</p><p className="truncate text-xs text-slate-500 dark:text-slate-400">{p.batchName}, by {fmtDate(p.endDate)}</p></div>
                                                {p.endDate < isoToday() ? <Chip tone="danger">Overdue</Chip> : <Chip tone={p.status === "IN_PROGRESS" ? "info" : "neutral"}>{p.status === "IN_PROGRESS" ? "In progress" : "Planned"}</Chip>}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </Panel>
                            <Panel title="Top students" note="By average test score" href="/students">
                                <StandoutsList students={students} />
                            </Panel>
                        </div>
                    </div>
                </div>
            </div>
        </PageTransition>
    );
}
