"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition, formatCurrencyCompact, getClassStatus } from "@/modules/teacher/components";
import { NextClassHero } from "./components/NextClassHero";
import { MetricRibbon } from "@/components/ui/MetricRibbon";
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
    const router = useRouter();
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
    const monthEntries = earnings.filter((e) => new Date(e.date).getMonth() === thisMonth);
    const thisMonthPaid = monthEntries.filter((e) => e.status === "PAID").reduce((sum, e) => sum + e.amount, 0);
    const thisMonthPending = monthEntries.filter((e) => e.status !== "PAID").reduce((sum, e) => sum + e.amount, 0);

    // Classes over the last 14 days, bucketed by day.
    const classesTrend = (() => {
        const days: { date: string; classes: number }[] = [];
        for (let i = 13; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(d.getDate() - i);
            const key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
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
    const dateLabel = new Date(now).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

    return (
        <PageTransition>
            <div className="flex-1">
                <div className="space-y-6 py-6 px-4 md:px-6 max-w-[1240px] mx-auto w-full">
                    <NextClassHero
                        firstName={firstName}
                        dateLabel={dateLabel}
                        focus={focusEntry?.item ?? null}
                        isLive={focusEntry?.status === "CURRENT"}
                        now={now}
                        onJoin={onJoin}
                        onExport={() => downloadDashboardReport(classes, earnings, students)}
                        exportDisabled={earnings.length === 0 && classes.length === 0}
                    />

                    <MetricRibbon
                        metrics={[
                            {
                                key: "upcoming",
                                label: "Upcoming",
                                value: upcoming.length,
                                hint: classesToday > 0 ? `${classesToday} today` : "Pending sessions",
                                onClick: () => router.push("/schedule"),
                            },
                            {
                                key: "completed",
                                label: "Completed",
                                value: completedCount,
                                hint: completedThisWeek > 0 ? `${completedThisWeek} this week` : "Classes taught",
                                onClick: () => router.push("/recordings"),
                            },
                            {
                                key: "students",
                                label: "Students",
                                value: students.length,
                                hint: "Active learners",
                                onClick: () => router.push("/students"),
                            },
                            {
                                key: "earnings",
                                label: "Earned this month",
                                value: formatCurrencyCompact(thisMonthPaid),
                                hint: `${formatCurrencyCompact(thisMonthPending)} pending`,
                                title: "Paid: already disbursed to you. Pending: earned this month but not yet paid out.",
                                onClick: () => router.push("/earnings"),
                            },
                        ]}
                    />

                    <div className="grid gap-8 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                        <section aria-labelledby="agenda-heading">
                            <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3 mb-5">
                                <h2 id="agenda-heading" className="text-lg font-bold text-[#11224E] dark:text-white">
                                    Agenda
                                </h2>
                                <Link href="/schedule" className="text-xs font-semibold text-slate-500 hover:text-[#F87B1B] underline underline-offset-4">
                                    Full schedule
                                </Link>
                            </div>
                            <AgendaSpine entries={agenda} onJoin={onJoin} now={now} />
                        </section>

                        <aside className="space-y-8 lg:border-l lg:border-slate-200 lg:dark:border-slate-800 lg:pl-8">
                            <section aria-labelledby="standouts-heading">
                                <div className="flex items-baseline justify-between gap-3 mb-4">
                                    <h2 id="standouts-heading" className="text-lg font-bold text-[#11224E] dark:text-white">
                                        Standouts
                                    </h2>
                                    <Link href="/students" className="text-xs font-semibold text-slate-500 hover:text-[#F87B1B] underline underline-offset-4">
                                        All students
                                    </Link>
                                </div>
                                <StandoutsList students={students} />
                            </section>
                            <section aria-labelledby="momentum-heading">
                                <h2 id="momentum-heading" className="text-lg font-bold text-[#11224E] dark:text-white mb-4">
                                    Momentum
                                </h2>
                                <MomentumPanel classesTrend={classesTrend} earningsTrend={earningsTrend} />
                            </section>
                        </aside>
                    </div>
                </div>
            </div>
        </PageTransition>
    );
}
