"use client";

import { OpenBook } from "@tailgrids/icons";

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

export function CourseCell({ course }: { course: AdminCourse }) {
    return (
        <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-center overflow-hidden shrink-0">
                {course.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={course.coverImageUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                    <OpenBook size={18} className="text-slate-300 dark:text-slate-600" />
                )}
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{course.title}</p>
        </div>
    );
}
