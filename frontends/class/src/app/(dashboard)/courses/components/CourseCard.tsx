"use client";

import Link from "next/link";
import { ChevronRight } from "@tailgrids/icons";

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

/** A course as a catalogue row: index numeral, title block, content counts. */
export function CourseCard({ course, index }: { course: Course; index: number }) {
    return (
        <li>
            <Link
                href={`/courses/${course.id}`}
                className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-4 px-5 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
            >
                <span className="text-2xl font-bold tabular-nums text-slate-300 dark:text-slate-600">{String(index + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{course.title}</span>
                    <span className="block truncate text-xs text-slate-500">
                        {[course.batchName, course.teacherName].filter(Boolean).join(" · ")}
                    </span>
                    {course.description && <span className="mt-1 line-clamp-1 block text-sm text-slate-600 dark:text-slate-400">{course.description}</span>}
                </span>
                <span className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="hidden text-right sm:block">
                        {course.moduleCount} module{course.moduleCount === 1 ? "" : "s"}
                        <br />
                        {course.episodeCount} episode{course.episodeCount === 1 ? "" : "s"}
                    </span>
                    <ChevronRight size={16} className="text-slate-400" />
                </span>
            </Link>
        </li>
    );
}
