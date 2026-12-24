"use client";

import { useScreen } from "@/hooks/useScreen";
import { useMemo } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { OpenBook, Plus } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/portal";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { CreateCourseModal } from "./components/CreateCourseModal";
import { CourseCard, type TeacherCourse } from "./components/CourseCard";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function TeacherCoursesPage() {
    const { session } = useTeacher();
    const token = session?.access_token || "";
    const router = useRouter();
    const { data, isLoading, error, mutate } = useSWR(token ? ["/teacher/courses", token] : null, swrFetcher);
    const courses: TeacherCourse[] = data?.courses || [];
    const [createOpen, setCreateOpen] = useScreen("new-subject", false);
    const groups = useMemo(() => {
        const map = new Map<string, TeacherCourse[]>();
        for (const c of courses) {
            const key = c.batchName || "Unassigned";
            map.set(key, [...(map.get(key) ?? []), c]);
        }
        return Array.from(map.entries());
    }, [courses]);

    return (
        <PageTransition>
            <PageShell
                title="Subjects"
                icon={<OpenBook size={20} />}
                actions={
                    <Button size="sm" leftSection={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                        Create subject
                    </Button>
                }
            >
                <div className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
                    {isLoading ? (
                        <div className="flex justify-center py-24">
                            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                        </div>
                    ) : error || !data?.success ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <p className="text-sm text-slate-500">Couldn't load your subjects. Try refreshing.</p>
                        </div>
                    ) : courses.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <OpenBook size={32} className="text-slate-300 mb-3" />
                            <p className="text-sm text-slate-500 mb-4">You haven't created any pre-recorded subjects yet.</p>
                            <Button size="sm" leftSection={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                                Create your first subject
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-8">
                            {groups.map(([batchName, list]) => (
                                <section key={batchName} aria-label={batchName}>
                                    <h2 className="pb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                                        {batchName} <span className="ml-1 tabular-nums text-slate-400">{list.length}</span>
                                    </h2>
                                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                        {list.map((c) => (
                                            <CourseCard key={c.id} course={c} />
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    )}
                </div>

                <CreateCourseModal
                    opened={createOpen}
                    onClose={() => setCreateOpen(false)}
                    token={token}
                    onCreated={(courseId) => {
                        mutate();
                        router.push(`/courses/${courseId}`);
                    }}
                />
            </PageShell>
        </PageTransition>
    );
}
