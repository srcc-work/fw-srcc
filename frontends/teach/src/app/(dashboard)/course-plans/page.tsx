"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { FileTextMultiple } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Select } from "@/components/ui/FormFields";
import { PageTransition } from "@/modules/teacher/components";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface TopicRow {
    id: string;
    title: string;
    covered: boolean;
    markedAt: string | null;
}

export default function CoursePlansPage() {
    const { classes, session } = useTeacher();
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const sortedClasses = useMemo(
        () => [...classes].sort((a, b) => new Date(b.scheduledFor).getTime() - new Date(a.scheduledFor).getTime()),
        [classes],
    );
    const [classId, setClassId] = useState<string | null>(null);
    useEffect(() => {
        if (!classId && sortedClasses.length > 0) setClassId(sortedClasses[0].id);
    }, [sortedClasses, classId]);

    const { data, isLoading, mutate } = useSWR(
        classId && token ? [`/classes/${classId}/topics`, token] : null,
        swrFetcher,
    );
    const topics: TopicRow[] = data?.topics || [];
    const [togglingId, setTogglingId] = useState<string | null>(null);

    async function toggleTopic(topic: TopicRow) {
        if (!classId) return;
        setTogglingId(topic.id);
        try {
            await apiFetch(`/classes/${classId}/topics/${topic.id}/toggle`, token, { method: "POST" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Couldn't update topic", message: err.message, color: "red" });
        } finally {
            setTogglingId(null);
        }
    }

    const coveredCount = topics.filter((t) => t.covered).length;

    return (
        <PageTransition>
            <PageShell
                title="Course Plans"
                icon={<FileTextMultiple size={20} />}
                actions={
                    <Select
                        placeholder="Select a class"
                        value={classId}
                        onChange={setClassId}
                        data={sortedClasses.map((c) => ({
                            value: c.id,
                            label: `${c.title} - ${new Date(c.scheduledFor).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
                        }))}
                        style={{ width: 280 }}
                    />
                }
            >
                <div className="flex-1 overflow-auto p-6 max-w-[1400px] mx-auto w-full">
                    {!classId ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center text-sm text-slate-500">
                            No classes yet - schedule one to track topics covered.
                        </div>
                    ) : isLoading ? (
                        <div className="flex justify-center py-24">
                            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                        </div>
                    ) : topics.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <FileTextMultiple size={32} className="text-slate-300 mb-3" />
                            <p className="text-sm text-slate-500">
                                No topics defined for this batch yet - admin sets up the syllabus in Course Plans.
                            </p>
                        </div>
                    ) : (
                        <div className="flex flex-col gap-4">
                            <div className="rounded-xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                                        Topics covered this class
                                    </span>
                                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                                        {coveredCount}/{topics.length}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-2">
                                {topics.map((t) => (
                                    <button
                                        key={t.id}
                                        onClick={() => toggleTopic(t)}
                                        disabled={togglingId === t.id}
                                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left transition-colors hover:border-[#11224E] disabled:opacity-60"
                                    >
                                        <span className="text-sm font-medium text-slate-900 dark:text-white">
                                            {t.title}
                                        </span>
                                        <span
                                            className={`shrink-0 w-6 h-6 rounded-md flex items-center justify-center border-2 transition-colors ${
                                                t.covered
                                                    ? "bg-[#11224E] border-[#11224E] text-white"
                                                    : "border-slate-300 dark:border-slate-600 text-transparent"
                                            }`}
                                        >
                                            {t.covered && (
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                                                    <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                            )}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </PageShell>
        </PageTransition>
    );
}
