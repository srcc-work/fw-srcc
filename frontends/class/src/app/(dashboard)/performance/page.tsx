"use client";

import { useMemo } from "react";
import useSWR from "swr";
import { TrendUp2 as IconPerformance, Pencil1, CertificateBadge1 as IconAward, Fire as Flame } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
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
            <div className="p-6 w-full flex flex-col gap-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                ) : attempts.length === 0 ? (
                    <EmptyState icon={<IconPerformance size={26} />} title="No test data yet" description="Attempt a test or exercise to start tracking your performance here." />
                ) : (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <StatCard label="Average Score" value={`${progress.averageScore}%`} icon={<IconPerformance size={20} />} />
                            <StatCard label="Attempts" value={progress.attempts} icon={<Pencil1 size={20} />} />
                            <StatCard label="Mastered Topics" value={progress.masteredTopics} icon={<IconAward size={20} />} />
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            <div className="lg:col-span-8 flex flex-col gap-6">
                                <div>
                                    <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Score trend</p>
                                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                                        {trendData.length >= 2 ? (
                                            <TrendChart data={trendData} dataKey="label" series={[{ name: "Score", color: "ocean.6" }]} unit="%" h={220} />
                                        ) : (
                                            <p className="text-sm text-slate-500 py-8 text-center">Attempt a few more tests to see your score trend over time.</p>
                                        )}
                                    </div>
                                </div>

                                {subjectStats.length > 0 && (
                                    <div>
                                        <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Subject-wise accuracy</p>
                                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                                            <SubjectAccuracyList subjects={subjectStats} />
                                        </div>
                                    </div>
                                )}

                                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
                                    <Flame size={18} className="text-[#F87B1B] shrink-0" />
                                    <p className="text-xs text-slate-500">
                                        Topic-level weak-point analysis is coming soon - it needs each question tagged with a topic, which isn&apos;t captured yet.
                                    </p>
                                </div>
                            </div>

                            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                                <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Recent scorecards</p>
                                <div className="flex flex-col gap-3">
                                    {attempts.slice(0, 8).map((a) => (
                                        <div key={a.submissionId} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{a.title}</p>
                                                    <p className="text-xs text-slate-500">{a.subject}{a.submittedAt ? ` · ${new Date(a.submittedAt).toLocaleDateString([], { day: "2-digit", month: "short" })}` : ""}</p>
                                                </div>
                                                <span className="text-sm font-bold text-[#11224E] dark:text-slate-200 shrink-0">
                                                    {a.score != null ? `${a.score}/${a.maxScore}` : "—"}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </PageShell>
    );
}
