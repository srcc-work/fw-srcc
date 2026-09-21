"use client";

import Link from "next/link";
import { OpenBook } from "@tailgrids/icons";
import { Chip, COURSE_STATUS_TONE } from "@/components/ui/Chip";

export interface TeacherCourse {
    id: string;
    batchId: string;
    title: string;
    description: string | null;
    coverImageUrl: string | null;
    status: string;
    createdAt: string;
    batchName: string;
}

export function CourseCard({ course }: { course: TeacherCourse }) {
    return (
        <Link
            href={`/courses/${course.id}`}
            className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-[#11224E]/30 dark:hover:border-sky-800 transition-colors"
        >
            <div className="h-28 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 overflow-hidden">
                {course.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={course.coverImageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                    <OpenBook size={28} className="text-slate-300 dark:text-slate-600" />
                )}
            </div>
            <div className="p-3.5 flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{course.title}</p>
                    <Chip tone={COURSE_STATUS_TONE[course.status] ?? "neutral"}>{course.status.replace("_", " ")}</Chip>
                </div>
                <p className="text-xs text-slate-500 truncate">{course.batchName}</p>
                {course.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">{course.description}</p>
                )}
            </div>
        </Link>
    );
}
