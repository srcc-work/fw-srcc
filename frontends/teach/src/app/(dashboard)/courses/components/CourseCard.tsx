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

/** Catalog row: small cover, title and blurb, status and date on the right.
 * Rows are grouped by batch on the page, so the batch is not repeated here. */
export function CourseCard({ course }: { course: TeacherCourse }) {
    return (
        <li>
            <Link
                href={`/courses/${course.id}`}
                className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
                <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    {course.coverImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={course.coverImageUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                        <OpenBook size={22} className="text-slate-400" />
                    )}
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block line-clamp-2 sm:truncate text-sm font-semibold text-slate-900 dark:text-white">{course.title}</span>
                    {course.description && <span className="mt-0.5 block text-xs text-slate-500 line-clamp-1">{course.description}</span>}
                </span>
                <span className="hidden sm:block shrink-0 text-xs tabular-nums text-slate-400">
                    {new Date(course.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
                <Chip tone={COURSE_STATUS_TONE[course.status] ?? "neutral"}>{course.status.replace("_", " ")}</Chip>
            </Link>
        </li>
    );
}
