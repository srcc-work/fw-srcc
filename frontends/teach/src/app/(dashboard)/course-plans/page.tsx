"use client";
import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { FileTextMultiple } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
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
        if (!classId && sortedClasses.length > 0) {
            const nowMs = Date.now();
            setClassId((sortedClasses.find((c) => new Date(c.scheduledFor).getTime() <= nowMs) ?? sortedClasses[0]).id);
        }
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
    const pct = topics.length ? Math.round((coveredCount / topics.length) * 100) : 0;
    const active = sortedClasses.find((c) => c.id === classId);

    return (
        <PageTransition>
            <PageShell title="Syllabus" icon={<FileTextMultiple size={20} />}>
                {sortedClasses.length === 0 ? (
                    <p className="py-24 text-center text-sm text-slate-500">No classes yet - schedule one to track topics covered.</p>
                ) : (
                    <div className="flex-1 p-4 sm:p-6 max-w-[1280px] mx-auto w-full grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] items-start">
                        <nav aria-label="Classes" className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden lg:max-h-[calc(100vh-9rem)] max-h-64 overflow-y-auto">
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {sortedClasses.map((c) => {
                                    const on = c.id === classId;
                                    return (
                                        <li key={c.id}>
                                            <button
                                                type="button"
                                                onClick={() => setClassId(c.id)}
                                                aria-current={on ? "true" : undefined}
                                                className={`w-full text-left px-4 py-3 transition-colors ${on ? "bg-[#11224E] text-white" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}
                                            >
                                                <span className={`block truncate text-sm font-semibold ${on ? "" : "text-slate-900 dark:text-white"}`}>{c.title}</span>
                                                <span className={`mt-0.5 block text-xs ${on ? "text-white/70" : "text-slate-500"}`}>
                                                    {new Date(c.scheduledFor).toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" })}
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </nav>

                        <section aria-label="Topics" className="min-w-0">
                            <header className="pb-4 border-b border-slate-200 dark:border-slate-800">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Topics covered</p>
                                <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{active?.title}</h2>
                                <div className="mt-3 flex items-center gap-3">
                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                        <div className="h-full rounded-full bg-[#F87B1B] transition-all" style={{ width: `${pct}%` }} />
                                    </div>
                                    <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{coveredCount}/{topics.length}</span>
                                </div>
                            </header>

                            {isLoading ? (
                                <div className="flex justify-center py-20">
                                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                                </div>
                            ) : topics.length === 0 ? (
                                <p className="py-20 text-center text-sm text-slate-500">
                                    No topics defined for this batch yet - the office adds the syllabus.
                                </p>
                            ) : (
                                <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {topics.map((t, i) => (
                                        <li key={t.id}>
                                            <button
                                                type="button"
                                                onClick={() => toggleTopic(t)}
                                                disabled={togglingId === t.id}
                                                role="checkbox"
                                                aria-checked={t.covered}
                                                className="w-full flex items-center gap-4 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 disabled:opacity-60 transition-colors"
                                            >
                                                <span className="w-6 shrink-0 text-right text-xs font-mono tabular-nums text-slate-400">{i + 1}</span>
                                                <span className={`flex-1 text-sm ${t.covered ? "text-slate-500 line-through" : "font-medium text-slate-900 dark:text-white"}`}>{t.title}</span>
                                                <span
                                                    className={`shrink-0 w-6 h-6 rounded-md flex items-center justify-center border-2 ${
                                                        t.covered ? "bg-[#11224E] border-[#11224E] text-white" : "border-slate-300 dark:border-slate-600 text-transparent"
                                                    }`}
                                                >
                                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                                                        <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                                                    </svg>
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </section>
                    </div>
                )}
            </PageShell>
        </PageTransition>
    );
}
