"use client";

import { useState } from "react";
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
    const [createOpen, setCreateOpen] = useState(false);

    return (
        <PageTransition>
            <PageShell
                title="Courses"
                icon={<OpenBook size={20} />}
                actions={
                    <Button size="sm" leftSection={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                        Create course
                    </Button>
                }
            >
                <div className="flex-1 overflow-auto p-6">
                    {isLoading ? (
                        <div className="flex justify-center py-24">
                            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                        </div>
                    ) : error || !data?.success ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <p className="text-sm text-slate-500">Couldn't load your courses. Try refreshing.</p>
                        </div>
                    ) : courses.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <OpenBook size={32} className="text-slate-300 mb-3" />
                            <p className="text-sm text-slate-500 mb-4">You haven't created any pre-recorded courses yet.</p>
                            <Button size="sm" leftSection={<Plus size={15} />} onClick={() => setCreateOpen(true)}>
                                Create your first course
                            </Button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                            {courses.map((c) => (
                                <CourseCard key={c.id} course={c} />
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
