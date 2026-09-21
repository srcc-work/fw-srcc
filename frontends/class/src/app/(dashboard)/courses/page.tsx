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
            <div className="p-6 w-full">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-8 flex flex-col gap-4">
                        {!error && !isLoading && courses.length > 0 && (
                            <TextInput placeholder="Search courses..." value={query} onChange={setQuery} leftSection={<Search1 size={15} />} className="max-w-sm" />
                        )}
                        {error ? (
                            <ApiErrorState onRetry={() => mutate()} />
                        ) : isLoading ? (
                            <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                        ) : filtered.length === 0 ? (
                            <EmptyState icon={<IconCourses size={26} />} title={courses.length === 0 ? "No courses yet" : "No matches"} description={courses.length === 0 ? "Recorded modules and lecture content will appear here once your teachers publish courses for your batch." : "Try a different search term."} />
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                                {filtered.map((c) => <CourseCard key={c.id} course={c} />)}
                            </div>
                        )}
                    </div>
                    <div className="lg:col-span-4 lg:sticky lg:top-6">
                        <CourseTopicTracker token={token} />
                    </div>
                </div>
            </div>
        </PageShell>
    );
}
