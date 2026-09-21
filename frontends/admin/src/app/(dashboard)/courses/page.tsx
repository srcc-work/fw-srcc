"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { OpenBook, Plus } from "@tailgrids/icons";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { colors } from "@/theme/tokens";
import { CourseRow, type AdminCourse } from "./components/CourseRow";
import { CreateCourseModal } from "./components/CreateCourseModal";
import { ReviewCourseModal } from "./components/ReviewCourseModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function AdminCoursesPage() {
    const { session } = useAdmin();
    const { colorScheme } = useColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";

    const { data, isLoading, mutate } = useSWR(token ? ["/admin/courses", token] : null, swrFetcher);
    const courses: AdminCourse[] = data?.courses || [];
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [reviewing, setReviewing] = useState<AdminCourse | null>(null);
    const [creating, setCreating] = useState(false);

    const filtered = useMemo(
        () => (statusFilter === "all" ? courses : courses.filter((cs) => cs.status === statusFilter)),
        [courses, statusFilter],
    );

    const stats = useMemo(() => ({
        total: courses.length,
        pendingReview: courses.filter((cs) => cs.status === "PENDING_REVIEW").length,
        published: courses.filter((cs) => cs.status === "PUBLISHED").length,
        draft: courses.filter((cs) => cs.status === "DRAFT").length,
    }), [courses]);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading courses...</p>
                ) : (
                    <div className="flex flex-col gap-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <StatCard label="Total Courses" value={stats.total} icon={<OpenBook size={20} />} delay={0.05} />
                            <StatCard label="Pending Review" value={stats.pendingReview} icon={<OpenBook size={20} />} delay={0.1} />
                            <StatCard label="Published" value={stats.published} icon={<OpenBook size={20} />} delay={0.15} />
                            <StatCard label="Draft" value={stats.draft} icon={<OpenBook size={20} />} delay={0.2} />
                        </div>

                        <div className="flex items-center justify-between flex-wrap gap-3">
                            <p className="font-semibold" style={{ color: c.textPrimary }}>Courses</p>
                            <div className="flex items-center gap-2">
                                <Select
                                    value={statusFilter}
                                    onChange={(v) => setStatusFilter(v || "all")}
                                    data={[
                                        { value: "all", label: "All" },
                                        { value: "DRAFT", label: "Draft" },
                                        { value: "PENDING_REVIEW", label: "Pending review" },
                                        { value: "PUBLISHED", label: "Published" },
                                        { value: "REJECTED", label: "Rejected" },
                                    ]}
                                    style={{ width: 170 }}
                                />
                                <Button leftSection={<Plus size={15} />} onClick={() => setCreating(true)}>New course</Button>
                            </div>
                        </div>

                        {filtered.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center">
                                <p className="text-sm" style={{ color: c.textMuted }}>No courses found.</p>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-2.5">
                                {filtered.map((course) => (
                                    <CourseRow key={course.id} course={course} onReview={setReviewing} />
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <CreateCourseModal
                opened={creating}
                onClose={() => setCreating(false)}
                token={token}
                onCreated={() => mutate()}
            />
            <ReviewCourseModal course={reviewing} token={token} onClose={() => setReviewing(null)} onUpdated={mutate} />
        </div>
    );
}
