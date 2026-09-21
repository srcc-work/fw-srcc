"use client";

import { useRouter } from "next/navigation";
import { OpenBook, Video, Book4 } from "@tailgrids/icons";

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

export function CourseCard({ course }: { course: Course }) {
    const router = useRouter();
    return (
        <button
            onClick={() => router.push(`/courses/${course.id}`)}
            className="text-left rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#11224E] dark:hover:border-sky-600 transition-colors"
        >
            <div className="h-28 flex items-center justify-center bg-[#11224E] overflow-hidden">
                {course.coverImageUrl ? (
                    <img src={course.coverImageUrl} alt={course.title} className="w-full h-full object-cover" />
                ) : (
                    <OpenBook size={32} className="text-[#F87B1B]" />
                )}
            </div>
            <div className="p-4">
                <p className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">{course.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{course.batchName}{course.teacherName ? ` · ${course.teacherName}` : ""}</p>
                {course.description && <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 line-clamp-2">{course.description}</p>}
                <div className="flex items-center gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Book4 size={13} /> {course.moduleCount} modules</span>
                    <span className="flex items-center gap-1"><Video size={13} /> {course.episodeCount} episodes</span>
                </div>
            </div>
        </button>
    );
}
