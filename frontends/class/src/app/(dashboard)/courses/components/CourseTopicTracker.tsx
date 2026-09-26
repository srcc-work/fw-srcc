"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { Select } from "@/components/ui/FormFields";
import { apiFetch } from "@/lib/portal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentBatchOption {
    id: string;
    name: string;
    subject: string;
}

interface TopicRow {
    id: string;
    title: string;
    covered: boolean;
    coveredAt: string | null;
}

// Read-only view into the course-plan topic tracker, folded into "My
// Courses" per CLAUDE.md's locked student IA ("My Courses - courses +
// read-only view into the course-plan topic tracker"). Admin defines the
// syllabus, teacher marks topics covered per class - this just renders that
// state, never writes to it.
export function CourseTopicTracker({ token }: { token: string }) {
    const { data: batchesData } = useSWR(token ? ["/student/batches", token] : null, swrFetcher);
    const batches: StudentBatchOption[] = batchesData?.batches || [];

    const [batchId, setBatchId] = useState<string | null>(null);
    useEffect(() => {
        if (!batchId && batches.length > 0) setBatchId(batches[0].id);
    }, [batches, batchId]);

    const { data, isLoading } = useSWR(
        token && batchId ? [`/student/batches/${batchId}/topics`, token] : null,
        swrFetcher,
    );
    const topics: TopicRow[] = data?.topics || [];
    const coveredCount = topics.filter((t) => t.covered).length;

    if (batches.length === 0) return null;

    return (
        <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Syllabus progress</h2>
                <Select
                    placeholder="Select a batch"
                    value={batchId}
                    onChange={setBatchId}
                    data={batches.map((b) => ({ value: b.id, label: `${b.name} (${b.subject})` }))}
                    style={{ width: 240 }}
                />
            </div>

            {isLoading ? (
                <p className="text-sm text-slate-500">Loading syllabus...</p>
            ) : topics.length === 0 ? (
                <p className="border-y border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800">No syllabus has been set up for this batch yet.</p>
            ) : (
                <>
                    <div className="mb-3 flex items-center gap-4">
                        <p className="text-3xl font-bold tabular-nums text-[#11224E] dark:text-white">
                            {topics.length > 0 ? Math.round((coveredCount / topics.length) * 100) : 0}%
                        </p>
                        <div className="flex-1">
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                    className="h-full rounded-full bg-[#F87B1B] transition-[width] duration-300"
                                    style={{ width: `${topics.length > 0 ? Math.round((coveredCount / topics.length) * 100) : 0}%` }}
                                />
                            </div>
                            <p className="mt-1.5 text-xs text-slate-500">{coveredCount} of {topics.length} topics covered</p>
                        </div>
                    </div>
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {topics.map((t) => (
                            <li key={t.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                                <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                                        t.covered ? "bg-[#11224E]" : "border border-slate-300 dark:border-slate-600"
                                    }`}
                                >
                                    {t.covered && (
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4">
                                            <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    )}
                                </span>
                                <span className={`flex-1 ${t.covered ? "text-slate-900 dark:text-white" : "text-slate-500"}`}>{t.title}</span>
                                {t.covered && t.coveredAt && (
                                    <span className="text-xs tabular-nums text-slate-400">
                                        {new Date(t.coveredAt).toLocaleDateString([], { day: "2-digit", month: "short" })}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}
