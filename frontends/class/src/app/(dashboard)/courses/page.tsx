"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { OpenBook as IconCourses, Search1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextInput } from "@/components/ui/FormFields";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { CourseCard } from "./components/CourseCard";
import { CourseTopicTracker } from "./components/CourseTopicTracker";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Course {
    id: string;
    title: string;
    description: string | null;
    coverImageUrl: string | null;
    batchName: string;
    teacherName: string | null;
    ownerType: "TEACHER" | "ADMIN";
    moduleCount: number;
    episodeCount: number;
}

export default function CoursesPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/courses", token] : null, swrFetcher);
    const courses: Course[] = data?.courses || [];
    const [query, setQuery] = useState("");

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return courses;
        return courses.filter((c) => c.title.toLowerCase().includes(q) || c.batchName.toLowerCase().includes(q));
    }, [courses, query]);

    return (
        <PageShell>
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 p-4 sm:p-6">
                <section>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">
                            Subjects <span className="ml-1 font-normal text-slate-400">{courses.length}</span>
                        </h2>
                        {!error && !isLoading && courses.length > 0 && (
                            <div className="w-full sm:w-72">
                                <TextInput placeholder="Search subjects..." value={query} onChange={setQuery} leftSection={<Search1 size={15} />} />
                            </div>
                        )}
                    </div>
                    {error ? (
                        <ApiErrorState onRetry={() => mutate()} />
                    ) : isLoading ? (
                        <div className="flex justify-center py-8"><span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" /></div>
                    ) : filtered.length === 0 ? (
                        <EmptyState icon={<IconCourses size={26} />} title={courses.length === 0 ? "No subjects yet" : "No matches"} description={courses.length === 0 ? "Recorded modules and lecture content will appear here once your teachers publish subjects for your batch." : "Try a different search term."} />
                    ) : (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {filtered.map((c, i) => <CourseCard key={c.id} course={c} index={i} />)}
                        </ul>
                    )}
                </section>

                <CourseTopicTracker token={token} />
            </div>
        </PageShell>
    );
}
