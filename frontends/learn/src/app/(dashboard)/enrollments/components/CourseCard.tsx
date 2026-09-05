"use client";

import { IconBooks, IconClock, IconCalendarClock, IconUsers } from "@tabler/icons-react";

export interface EnrolledCourse {
    id: string;
    name: string;
    subject: string;
    grade: string;
    teacherName: string;
    monthlyPrice: number | null;
    studentCount: number;
    maxStudents: number;
    nextClassAt: string | null;
    progressPct: number | null;
}

export interface AvailableBundle {
    id: string;
    name: string;
    subjects: string[];
    grades: string[];
    monthlyPrice: number;
    bundleType: string;
    alreadyRequested: boolean;
    subjectConflict: boolean;
}

export function EnrolledCourseCard({ course, onViewSchedule }: { course: EnrolledCourse; onViewSchedule: (batchId: string) => void }) {
    return (
        <div className="bg-white dark:bg-[#0B1121] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col h-full">
            <div className="h-24 relative overflow-hidden bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center">
                <IconBooks className="w-8 h-8 text-white/70" />
                <span className="absolute top-3 left-3 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider rounded-md bg-white/90 text-sky-700 shadow-sm">
                    Enrolled
                </span>
            </div>
            <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-bold text-lg text-slate-900 dark:text-white line-clamp-1 mb-1">
                    {course.subject} - {course.grade}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Teacher: {course.teacherName}</p>

                {course.progressPct !== null && (
                    <div className="mb-3">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                            <span>Current Progress</span>
                            <span className="font-semibold">{course.progressPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div className="h-full bg-sky-500" style={{ width: `${course.progressPct}%` }} />
                        </div>
                    </div>
                )}

                <div className="flex flex-col gap-1.5 mb-4 mt-auto text-xs text-slate-500 dark:text-slate-400">
                    {course.nextClassAt && (
                        <div className="flex items-center gap-2">
                            <IconCalendarClock size={14} className="text-slate-400 shrink-0" />
                            <span className="font-medium truncate">
                                Next class: {new Date(course.nextClassAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}
                            </span>
                        </div>
                    )}
                    <div className="flex items-center gap-2">
                        <IconUsers size={14} className="text-slate-400 shrink-0" />
                        <span className="font-medium truncate">{course.studentCount}/{course.maxStudents} students</span>
                    </div>
                </div>

                <button
                    onClick={() => onViewSchedule(course.id)}
                    className="text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 transition-colors px-4 py-2.5 rounded-lg shadow-sm text-center"
                >
                    Go to Course
                </button>
            </div>
        </div>
    );
}

export function AvailableBundleCard({ bundle, onEnroll }: { bundle: AvailableBundle; onEnroll: (bundleId: string) => void }) {
    const disabled = bundle.alreadyRequested || bundle.subjectConflict;
    return (
        <div className="bg-white dark:bg-[#0B1121] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col h-full">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mb-3">
                <IconClock size={18} className="text-sky-600 dark:text-sky-400" />
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1">{bundle.name}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 line-clamp-2">
                {bundle.subjects.join(", ")} · {bundle.grades.join(", ")}
            </p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mb-4 mt-auto">
                ₹{bundle.monthlyPrice.toLocaleString("en-IN")}<span className="text-xs font-normal text-slate-400">/mo</span>
            </p>
            <button
                onClick={() => onEnroll(bundle.id)}
                disabled={disabled}
                className="text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors px-4 py-2.5 rounded-lg shadow-sm text-center"
            >
                {bundle.alreadyRequested ? "Already Requested" : bundle.subjectConflict ? "Subject Overlap" : "Enroll Now"}
            </button>
        </div>
    );
}
