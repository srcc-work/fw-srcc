"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { DoubleCheckMark } from "@tailgrids/icons";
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
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                <div className="flex items-center gap-2">
                    <DoubleCheckMark size={18} className="text-[#11224E] dark:text-[#F87B1B]" />
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">Syllabus Progress</p>
                </div>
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
                <p className="text-sm text-slate-500">No syllabus has been set up for this batch yet.</p>
            ) : (
                <div className="flex flex-col gap-4">
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-medium text-slate-500">Topics covered</span>
                            <span className="text-xs font-bold text-slate-900 dark:text-white">{coveredCount}/{topics.length}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-[#11224E] dark:bg-[#F87B1B] transition-[width] duration-300"
                                style={{ width: `${topics.length > 0 ? Math.round((coveredCount / topics.length) * 100) : 0}%` }}
                            />
                        </div>
                    </div>
                    <ul className="flex flex-col gap-1.5">
                        {topics.map((t) => (
                            <li key={t.id} className="flex items-center gap-2.5 text-sm">
                                <span
                                    className={`shrink-0 w-4 h-4 rounded flex items-center justify-center ${
                                        t.covered ? "bg-[#11224E] dark:bg-[#F87B1B]" : "border border-slate-300 dark:border-slate-600"
                                    }`}
                                >
                                    {t.covered && (
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4">
                                            <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    )}
                                </span>
                                <span className={t.covered ? "text-slate-900 dark:text-white" : "text-slate-500"}>{t.title}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
