"use client";

import { OpenBook } from "@tailgrids/icons";
import { Chip, COURSE_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";

export interface AdminCourse {
    id: string;
    batchId: string;
    title: string;
    description: string | null;
    coverImageUrl: string | null;
    status: string;
    ownerType: string;
    createdAt: string;
    batchName: string;
    ownerName: string | null;
}

export function CourseRow({ course, onReview }: { course: AdminCourse; onReview: (course: AdminCourse) => void }) {
    return (
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-center overflow-hidden shrink-0">
                {course.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={course.coverImageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                    <OpenBook size={18} className="text-slate-300 dark:text-slate-600" />
                )}
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{course.title}</p>
                <p className="text-xs text-slate-500 truncate">
                    {course.batchName} · {course.ownerName || "Unknown owner"} · {course.ownerType === "ADMIN" ? "Admin-authored" : "Teacher-authored"}
                </p>
            </div>
            <Chip tone={COURSE_STATUS_TONE[course.status] ?? "neutral"}>{course.status.replace("_", " ")}</Chip>
            <Button variant="outline" color="gray" onClick={() => onReview(course)}>Review</Button>
        </div>
    );
}
