"use client";
import { IconBooks, IconSchool, IconLoader2 } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PageTransition, getClassStatus } from "@/modules/student/components";
import { StatCard } from "@/components/ui/StatCard";
import { EnrolledCourseCard, AvailableBundleCard, EnrolledCourse, AvailableBundle } from "./components/CourseCard";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { ApiErrorState } from "@/components/ApiErrorState";

const swrFetcher = async ([url, token]: [string, string]) => {
    const res = await apiFetch(url, token);
    if (!res.success) throw new Error(res.error || "Failed to fetch");
    return res;
};

export default function MyEnrollments() {
    const { session, classes } = useStudent();
    const router = useRouter();

    const { data: batchesData, isLoading: batchesLoading, error: batchesError, mutate: batchesMutate } = useSWR(
        session ? ["/student/batches", session.access_token] : null,
        swrFetcher, { dedupingInterval: 10_000 },
    );
    const { data: selectionData, isLoading: selectionLoading, error: selectionError, mutate: selectionMutate } = useSWR(
        session ? ["/student/course-selection/data", session.access_token] : null,
        swrFetcher, { dedupingInterval: 10_000 },
    );

    if (batchesError) return <ApiErrorState onRetry={() => batchesMutate()} />;
    if (selectionError) return <ApiErrorState onRetry={() => selectionMutate()} />;

    const loading = batchesLoading || selectionLoading;
    const rawBatches: any[] = batchesData?.batches || [];
    const now = Date.now();

    const myCourses: EnrolledCourse[] = rawBatches.map((b) => {
        const batchClasses = classes.filter((c) => c.batchId === b.batchId || c.courseId === b.batchId);
        const upcoming = batchClasses
            .filter((c) => getClassStatus(c, now) === "CURRENT" || getClassStatus(c, now) === "SCHEDULED")
            .sort((a, b2) => new Date(a.scheduledFor).getTime() - new Date(b2.scheduledFor).getTime())[0];
        const completedCount = batchClasses.filter((c) => getClassStatus(c, now) === "COMPLETED").length;
        const progressPct = batchClasses.length > 0 ? Math.round((completedCount / batchClasses.length) * 100) : null;

        return {
            id: b.batchId,
            name: b.name,
            subject: b.subject,
            grade: b.grade,
            teacherName: b.teacherName,
            monthlyPrice: b.monthlyPrice,
            studentCount: b.studentCount,
            maxStudents: b.maxStudents,
            nextClassAt: upcoming?.scheduledFor || null,
            progressPct,
        };
    });

    const availableBundles: AvailableBundle[] = (selectionData?.bundles || []).map((b: any) => ({
        id: b.id,
        name: b.name,
        subjects: b.subjects,
        grades: b.grades,
        monthlyPrice: b.monthlyPrice,
        bundleType: b.bundleType,
        alreadyRequested: b.alreadyRequested,
        subjectConflict: b.subjectConflict,
    }));

    const onViewSchedule = (batchId: string) => router.push(`/schedule?batchId=${batchId}`);
    const onEnroll = () => router.push(`/course-selection`);

    return (
        <PageTransition>
            <div className="w-full max-w-7xl mx-auto pt-2 pb-10">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-8 gap-4">
                    <div>
                        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white mb-2">
                            My Courses
                        </h1>
                        <p className="text-slate-500 dark:text-slate-400">
                            Access your enrolled courses and discover new ones.
                        </p>
                    </div>
                </div>
                {loading ? (
                    <div className="flex justify-center items-center py-20">
                        <IconLoader2 className="animate-spin text-sky-600 w-8 h-8" />
                    </div>
                ) : (
                    <div className="space-y-12">
                        <section className="grid gap-4 sm:grid-cols-2">
                            <StatCard
                                label="Enrolled Courses"
                                value={myCourses.length}
                                hint="Active batches"
                                icon={<IconSchool size={20} />}
                                delay={0.1}
                            />
                            <StatCard
                                label="Available to Enroll"
                                value={availableBundles.length}
                                hint="Bundles for your grade"
                                icon={<IconBooks size={20} />}
                                delay={0.2}
                            />
                        </section>

                        <div>
                            <div className="flex items-center gap-4 mb-6">
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                    Enrolled Courses
                                </h3>
                                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800"></div>
                                <span className="text-sm font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                                    {myCourses.length} Active
                                </span>
                            </div>
                            {myCourses.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800">
                                    <IconBooks size={32} className="mb-3 opacity-20" />
                                    <p className="text-sm">
                                        You haven&apos;t enrolled in any batches yet.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                                    {myCourses.map((course) => (
                                        <EnrolledCourseCard key={course.id} course={course} onViewSchedule={onViewSchedule} />
                                    ))}
                                </div>
                            )}
                        </div>

                        <div>
                            <div className="flex items-center gap-4 mb-6">
                                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                                    Available to Enroll
                                </h3>
                                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800"></div>
                                <span className="text-sm font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                                    {availableBundles.length}
                                </span>
                            </div>

                            {availableBundles.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10 text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800">
                                    <IconBooks size={32} className="mb-3 opacity-20" />
                                    <p className="text-sm">
                                        No bundles available for your grade right now.
                                    </p>
                                </div>
                            ) : (
                                <div className="grid gap-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                                    {availableBundles.map((bundle) => (
                                        <AvailableBundleCard key={bundle.id} bundle={bundle} onEnroll={onEnroll} />
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </PageTransition>
    );
}
