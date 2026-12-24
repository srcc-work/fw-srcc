"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { Search1, UserMultiple4, ChevronLeft, ChevronRight } from "@tailgrids/icons";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { StudentProfileModal } from "@/components/StudentProfileModal";
import { MetricRibbon } from "@/components/ui/MetricRibbon";
import { PageShell } from "@/components/PageShell";
import { shortId } from "@/lib/shortId";
import { StudentRow } from "./components/StudentRow";

const PAGE_SIZE = 10;

export default function Students() {
    const { students, session } = useTeacher();
    const [searchQuery, setSearchQuery] = useState("");
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [selectedStudentId, setSelectedStudentId] = useScreen<string | null>("student", null, (id) => id);

    const gradeOptions = useMemo(
        () => Array.from(new Set(students.flatMap((s) => (s.batches || []).map((b) => b.grade).filter(Boolean)))) as string[],
        [students],
    );

    const filteredStudents = useMemo(() => {
        const q = searchQuery.toLowerCase();
        return students.filter((s) => {
            const matchesSearch = s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || shortId(s.id).toLowerCase().includes(q);
            const matchesGrade = !gradeFilter || (s.batches || []).some((b) => b.grade === gradeFilter);
            return matchesSearch && matchesGrade;
        });
    }, [students, searchQuery, gradeFilter]);

    const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
    const pageItems = filteredStudents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const avgScore = students.length ? Math.round(students.reduce((sum, s) => sum + (s.avgScore || 0), 0) / students.length) : 0;
    const totalTests = students.reduce((sum, s) => sum + (s.examsCompleted || 0), 0);

    const chips: { id: string | null; label: string }[] = [{ id: null, label: "All grades" }, ...gradeOptions.map((g) => ({ id: g, label: g }))];

    return (
        <PageTransition>
            <PageShell title="Student Directory" icon={<UserMultiple4 size={20} />}>
                <div className="flex-1 p-4 sm:p-6 max-w-[1280px] mx-auto w-full space-y-6">
                    <MetricRibbon
                        metrics={[
                            { key: "students", label: "Students", value: students.length, hint: "Across all batches" },
                            { key: "avg", label: "Class average", value: `${avgScore}%`, hint: "All exams, all students" },
                            { key: "tests", label: "Tests completed", value: totalTests, hint: "Total submissions" },
                        ]}
                    />

                    <section aria-label="Roster">
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                            <div role="radiogroup" aria-label="Grade" className="flex flex-wrap gap-1.5">
                                {chips.map((c) => (
                                    <button
                                        key={c.label}
                                        type="button"
                                        role="radio"
                                        aria-checked={gradeFilter === c.id}
                                        onClick={() => {
                                            setGradeFilter(c.id);
                                            setPage(1);
                                        }}
                                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                            gradeFilter === c.id
                                                ? "border-[#11224E] bg-[#11224E] text-white"
                                                : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                        }`}
                                    >
                                        {c.label}
                                    </button>
                                ))}
                            </div>
                            <label className="relative w-full sm:w-64">
                                <span className="sr-only">Search students</span>
                                <Search1 className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                <input
                                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:border-[#F87B1B] transition-colors text-sm outline-none"
                                    placeholder="Search name, email or ID"
                                    value={searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setPage(1);
                                    }}
                                />
                            </label>
                        </div>

                        {pageItems.length === 0 ? (
                            <p className="py-14 text-center text-sm text-slate-500">
                                {students.length === 0 ? "No students currently enrolled." : "No students match these filters."}
                            </p>
                        ) : (
                            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                {pageItems.map((s) => (
                                    <StudentRow key={s.id} student={s} onOpen={setSelectedStudentId} />
                                ))}
                            </ul>
                        )}

                        {filteredStudents.length > 0 && (
                            <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                                <p className="text-xs text-slate-500">
                                    {(page - 1) * PAGE_SIZE + 1}-{(page - 1) * PAGE_SIZE + pageItems.length} of {filteredStudents.length}
                                </p>
                                {totalPages > 1 && (
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={page === 1}
                                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                                            className="rounded-lg p-2 disabled:opacity-40 border border-slate-200 dark:border-slate-700 text-slate-500"
                                            aria-label="Previous page"
                                        >
                                            <ChevronLeft size={14} />
                                        </button>
                                        <span className="px-2 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                                            {page} / {totalPages}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={page === totalPages}
                                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                            className="rounded-lg p-2 disabled:opacity-40 border border-slate-200 dark:border-slate-700 text-slate-500"
                                            aria-label="Next page"
                                        >
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>
                </div>

                <StudentProfileModal
                    userId={selectedStudentId || ""}
                    opened={!!selectedStudentId}
                    onClose={() => setSelectedStudentId(null)}
                    token={session?.access_token || ""}
                />
            </PageShell>
        </PageTransition>
    );
}
