"use client";

import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { OpenBook, Plus } from "@tailgrids/icons";
import { useColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { FilterPills } from "@/components/ui/FilterPills";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, COURSE_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { colors } from "@/theme/tokens";
import { CourseCell, type AdminCourse } from "./components/CourseRow";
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
    const [reviewing, setReviewing] = useScreen<AdminCourse | null>("subject", null, (id) => courses.find((x) => x.id === id));
    const [creating, setCreating] = useScreen("new-subject", false);

    const filtered = useMemo(
        () => (statusFilter === "all" ? courses : courses.filter((cs) => cs.status === statusFilter)),
        [courses, statusFilter],
    );

    const countOf = (s: string) => courses.filter((cs) => cs.status === s).length;

    const columns: ManagementTableColumn<AdminCourse>[] = [
        { key: "course", label: "Subject", render: (course) => <CourseCell course={course} /> },
        { key: "batch", label: "Batch", render: (course) => <span className="text-sm">{course.batchName}</span> },
        {
            key: "owner",
            label: "Author",
            render: (course) => (
                <div>
                    <p className="text-sm">{course.ownerName || "Unknown owner"}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{course.ownerType === "ADMIN" ? "Admin" : "Teacher"}</p>
                </div>
            ),
        },
        { key: "created", label: "Created", render: (course) => <span className="text-sm">{new Date(course.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span> },
        {
            key: "status",
            label: "Status",
            render: (course) => <Chip tone={COURSE_STATUS_TONE[course.status] ?? "neutral"}>{course.status.replace("_", " ")}</Chip>,
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-6">
                <StatStrip>
                    <StatCard label="Total Subjects" value={courses.length} icon={<OpenBook size={20} />} />
                    <StatCard label="Pending Review" value={countOf("PENDING_REVIEW")} icon={<OpenBook size={20} />} />
                    <StatCard label="Published" value={countOf("PUBLISHED")} icon={<OpenBook size={20} />} />
                    <StatCard label="Draft" value={countOf("DRAFT")} icon={<OpenBook size={20} />} />
                </StatStrip>

                <ManagementTable
                    rows={filtered}
                    columns={columns}
                    getId={(cs) => cs.id}
                    getSearchText={(cs) => `${cs.title} ${cs.batchName} ${cs.ownerName || ""}`}
                    searchPlaceholder="Search subjects..."
                    emptyMessage="No subjects found."
                    isLoading={isLoading}
                    onRowClick={setReviewing}
                    toolbar={
                        <div className="flex items-center gap-3 flex-wrap">
                            <FilterPills
                                value={statusFilter}
                                onChange={setStatusFilter}
                                options={[
                                    { value: "all", label: "All", count: courses.length },
                                    { value: "PENDING_REVIEW", label: "Pending review", count: countOf("PENDING_REVIEW") },
                                    { value: "PUBLISHED", label: "Published", count: countOf("PUBLISHED") },
                                    { value: "DRAFT", label: "Draft", count: countOf("DRAFT") },
                                    { value: "REJECTED", label: "Rejected", count: countOf("REJECTED") },
                                ]}
                            />
                            <Button leftSection={<Plus size={15} />} onClick={() => setCreating(true)}>New subject</Button>
                        </div>
                    }
                    renderActions={(course) => (
                        <Button variant="outline" color="gray" onClick={() => setReviewing(course)}>Review</Button>
                    )}
                />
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
