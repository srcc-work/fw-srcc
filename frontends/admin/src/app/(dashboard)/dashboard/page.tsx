"use client";
import { QuickActions } from "@/components/workflow/Workflows";
import Link from "next/link";
import { OpenBook as Book, Briefcase4, CalendarTime, CheckCircle1, FileTextMultiple, Hat1, Plus, RefreshCircle1Clockwise, UserMultiple1, UserMultiple4, Wallet2, ClockThree, Envelope1, Telephone1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { LiveScheduleViewer } from "@/components/LiveScheduleViewer";
import { GettingStarted } from "@/components/workspace/GettingStarted";
import { LatestNotices } from "@/components/workspace/NoticeBoard";
import { CompareChart } from "@/components/charts/CompareChart";
import { TrendChart } from "@/components/charts/TrendChart";
import { DashboardSkeleton, Panel, TodoList } from "@/components/ui/Panel";
import { StatGrid, StatTile } from "@/components/ui/StatTile";
import { BAND_BUTTON, BAND_BUTTON_LINE, WelcomeBand } from "@/components/ui/WelcomeBand";
import { useAdminData } from "@/hooks/useAdminApi";
import { fmtDate, inr } from "@/lib/format";
import { useAdmin } from "@/modules/admin/AdminContext";

export default function AdminDashboardPage() {
    const { fullName } = useAdmin();
    const { data, error, mutate } = useAdminData<any>("/admin/dashboard-stats");
    const s = data?.stats, a = data?.attention;

    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 sm:p-6">
            <WelcomeBand
                name={(fullName || "there").split(" ")[0]}
                scene="ledger"
                actions={<>
                    <Link href="/batches" className={BAND_BUTTON}><CalendarTime size={16} /> Batches and classes</Link>
                    <Link href="/students" className={BAND_BUTTON_LINE}><Plus size={16} /> Add a student</Link>
                </>}
            >
                {s && (
                    <p className="max-w-xl text-lg text-white/90">
                        {s.classesToday === 0 ? "No classes today" : `${s.classesToday} class${s.classesToday === 1 ? "" : "es"} today`}, {s.upcomingClasses} in the next 7 days. {s.revenueToday > 0 ? `${inr(s.revenueToday)} collected so far today.` : "No fees collected yet today."}
                    </p>
                )}
            </WelcomeBand>
            <QuickActions />
            <GettingStarted />

            {error ? (
                <div role="alert" className="flex flex-col items-center gap-4 py-16 text-center">
                    <p className="text-sm text-slate-600 dark:text-slate-300">The figures could not be loaded. Check your connection and try again.</p>
                    <Button onClick={() => mutate()}>Try again</Button>
                </div>
            ) : !s ? <DashboardSkeleton /> : (
                <>
                    <StatGrid>
                        <StatTile label="Collected this month" value={inr(s.revenueThisMonth)} hint={`${inr(s.totalRevenue)} in 6 months`} icon={<Wallet2 />} href="/payments" />
                        <StatTile label="Fees still to come" value={inr(s.pendingRevenue)} hint={s.overdueAmount > 0 ? `${inr(s.overdueAmount)} is overdue` : "Nothing overdue"} icon={<ClockThree />} href="/fees" />
                        <StatTile label="Students" value={s.totalStudents} hint={`${s.activeBatches} active batches`} icon={<UserMultiple4 />} href="/students" />
                        <StatTile label="Teachers" value={s.totalTeachers} hint={`${s.completedRecently} classes held in 14 days`} icon={<Hat1 />} href="/teachers" />
                    </StatGrid>

                    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                        <div className="flex min-w-0 flex-col gap-6">
                            <Panel title="Fees collected" note="Last 6 months" href="/payments" linkLabel="Payments">
                                {data.revenueTrend.some((d: any) => d.Revenue > 0)
                                    ? <CompareChart data={data.revenueTrend} dataKey="month" series={[{ name: "Revenue", color: "#F87B1B" }]} h={240} valueFormatter={inr} />
                                    : <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">Fees appear here once the first payment is recorded.</p>}
                            </Panel>
                            <Panel title="Classes" note="Last 14 days" href="/schedule" linkLabel="Schedule">
                                {data.classesTrend.some((d: any) => d.Classes > 0)
                                    ? <TrendChart data={data.classesTrend} dataKey="date" series={[{ name: "Classes", color: "#11224E" }]} h={220} />
                                    : <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No classes in the last 14 days.</p>}
                            </Panel>
                        </div>
                        <div className="flex min-w-0 flex-col gap-6">
                            <Panel title="Needs your attention">
                                <TodoList clear="Nothing is waiting for you." items={[
                                    { label: "Overdue fee installments", count: a.overdueFees, href: "/fees", icon: <Wallet2 />, urgent: true },
                                    { label: "New registrations", count: a.registrations, href: "/enrollment", icon: <UserMultiple1 /> },
                                    { label: "Leave requests", count: a.leaves, href: "/leaves", icon: <CalendarTime /> },
                                    { label: "Unanswered doubts", count: a.doubts, href: "/doubts", icon: <FileTextMultiple /> },
                                    { label: "Batch change requests", count: a.batchChanges, href: "/batches", icon: <RefreshCircle1Clockwise /> },
                                    { label: "New enquiries", count: a.enquiries, href: "/enquiries?stage=NEW", icon: <Envelope1 /> },
                                    { label: "Enquiries to call back", count: a.followUps, href: "/enquiries?due=1", icon: <Telephone1 />, urgent: true },
                                    { label: "Teacher applications", count: a.applications, href: "/career-applications", icon: <Briefcase4 /> },
                                    { label: "Book requests", count: a.bookRequests, href: "/library", icon: <Book /> },
                                    { label: "Study seat requests", count: a.seatRequests, href: "/study-room?tab=requests", icon: <Book /> },
                                    { label: "Books not returned", count: a.overdueBooks, href: "/library", icon: <Book />, urgent: true },
                                ]} />
                            </Panel>
                            <LatestNotices />
                            <Panel title="Latest fees" href="/receipts" linkLabel="Receipts">
                                {data.recentFeeCollections.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">No fee payments yet.</p> : (
                                    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {data.recentFeeCollections.map((p: any) => (
                                            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold">{p.studentName}</p>
                                                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{[p.detail, fmtDate(p.date)].filter(Boolean).join(", ")}</p>
                                                </div>
                                                <span className="flex shrink-0 items-center gap-1.5 text-sm font-bold tabular-nums"><CheckCircle1 size={14} className="text-emerald-600 dark:text-emerald-400" />{inr(p.amount)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </Panel>
                            {data.batchesBySubject.length > 0 && (
                                <Panel title="Active batches by subject" href="/batches" linkLabel="Batches">
                                    <ul className="flex flex-col gap-3">
                                        {data.batchesBySubject.map((d: any) => (
                                            <li key={d.name}>
                                                <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{d.name}</span><span className="font-bold tabular-nums">{d.value}</span></div>
                                                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-[var(--chart-navy)]" style={{ width: `${(d.value / data.batchesBySubject[0].value) * 100}%` }} /></div>
                                            </li>
                                        ))}
                                    </ul>
                                </Panel>
                            )}
                        </div>
                    </div>

                    <section>
                        <h2 className="mb-3 text-base font-bold text-[#11224E] dark:text-white">Classes and calendar</h2>
                        <LiveScheduleViewer />
                    </section>
                </>
            )}
        </div>
    );
}
