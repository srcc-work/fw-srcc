"use client";

import { useMemo } from "react";
import Link from "next/link";
import useSWR from "swr";
import { TrendUp2 as IconPerformance, Pencil1, CertificateBadge1 as IconAward, ArrowRight } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatLine } from "@/components/ui/StatLine";
import { TrendChart } from "@/components/charts/TrendChart";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { SubjectAccuracyList } from "./components/SubjectAccuracyList";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Attempt {
    submissionId: string;
    title: string;
    classTitle: string;
    subject: string;
    score: number | null;
    maxScore: number;
    feedback: string | null;
    submittedAt: number | null;
}

export default function PerformancePage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/progress", token] : null, swrFetcher);
    const progress = data?.progress;
    const attempts: Attempt[] = progress?.recentAttempts || [];

    const subjectStats = useMemo(() => {
        const bySubject = new Map<string, { attempts: number; totalPct: number }>();
        for (const a of attempts) {
            if (a.score == null || !a.maxScore) continue;
            const pct = (a.score / a.maxScore) * 100;
            const cur = bySubject.get(a.subject) || { attempts: 0, totalPct: 0 };
            cur.attempts += 1;
            cur.totalPct += pct;
            bySubject.set(a.subject, cur);
        }
        return Array.from(bySubject.entries())
            .map(([subject, v]) => ({ subject, attempts: v.attempts, accuracy: Math.round(v.totalPct / v.attempts) }))
            .sort((a, b) => b.attempts - a.attempts);
    }, [attempts]);

    const trendData = useMemo(() => {
        return attempts
            .filter((a) => a.score != null && a.maxScore && a.submittedAt)
            .map((a, i) => ({
                label: a.submittedAt ? new Date(a.submittedAt).toLocaleDateString([], { day: "2-digit", month: "short" }) : `#${i + 1}`,
                Score: Math.round(((a.score || 0) / a.maxScore) * 100),
            }));
    }, [attempts]);

    return (
        <PageShell>
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 p-4 sm:p-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" /></div>
                ) : attempts.length === 0 ? (
                    <EmptyState icon={<IconPerformance size={26} />} title="No test data yet" description="Attempt a test or exercise to start tracking your performance here." />
                ) : (
                    <>
                        <StatLine items={[{ label: "Average score", value: `${progress.averageScore}%` }, { label: "Attempts", value: progress.attempts }, { label: "Mastered topics", value: progress.masteredTopics }]} />

                        <section>
                            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Score trend</h2>
                            {trendData.length >= 2 ? (
                                <TrendChart data={trendData} dataKey="label" series={[{ name: "Score", color: "ocean.6" }]} unit="%" h={220} />
                            ) : (
                                <p className="border-y border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800">
                                    Attempt a few more tests to see your score trend over time.
                                </p>
                            )}
                        </section>

                        {subjectStats.length > 0 && (
                            <section>
                                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Subject-wise accuracy</h2>
                                <SubjectAccuracyList subjects={subjectStats} />
                            </section>
                        )}

                        <section>
                            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Recent scorecards</h2>
                            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                {attempts.slice(0, 8).map((a) => {
                                    const pct = a.score != null && a.maxScore ? Math.round((a.score / a.maxScore) * 100) : null;
                                    return (
                                        <li key={a.submissionId} className="grid gap-x-5 gap-y-1.5 px-5 py-3.5 sm:grid-cols-[1fr_10rem_4rem] sm:items-center">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{a.title}</p>
                                                <p className="text-xs text-slate-500">
                                                    {a.subject}
                                                    {a.submittedAt ? ` · ${new Date(a.submittedAt).toLocaleDateString([], { day: "2-digit", month: "short" })}` : ""}
                                                </p>
                                            </div>
                                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                <div className="h-full rounded-full bg-[#F87B1B]" style={{ width: `${pct ?? 0}%` }} />
                                            </div>
                                            <span className="text-sm font-bold tabular-nums text-[#11224E] dark:text-slate-200 sm:text-right">
                                                {a.score != null ? `${a.score}/${a.maxScore}` : "—"}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>

                        <Link href="/report-card" className="raise flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-[#11224E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#F87B1B]">
                            <span><span className="block font-bold text-[#11224E] dark:text-white">Your weak and strong topics</span><span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">The report card shows them with your attendance and homework, ready to print.</span></span>
                            <ArrowRight size={18} className="shrink-0 text-[#F87B1B]" />
                        </Link>
                    </>
                )}
            </div>
        </PageShell>
    );
}
