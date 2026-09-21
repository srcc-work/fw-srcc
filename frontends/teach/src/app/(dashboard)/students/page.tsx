"use client";
import { useMemo, useState } from "react";
import { Search1, UserMultiple4, CertificateBadge1, BarChart2, ChevronLeft, ChevronRight } from "@tailgrids/icons";
import { Envelope1, Phone } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { StudentProfileModal } from "@/components/StudentProfileModal";
import { StatCard } from "@/components/ui/StatCard";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

const Search = (p: any) => <Search1 {...p} />;
const Users = (p: any) => <UserMultiple4 {...p} />;

import { PageShell } from "@/components/PageShell";

const PAGE_SIZE = 8;

export default function Students() {
    const { students, exams, session } = useTeacher();
    const [searchQuery, setSearchQuery] = useState("");
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
        null,
    );

    const gradeOptions = useMemo(
        () =>
            Array.from(
                new Set(
                    students.flatMap((s) => (s.batches || []).map((b) => b.grade).filter(Boolean)),
                ),
            ) as string[],
        [students],
    );

    const filteredStudents = useMemo(
        () =>
            students.filter((s) => {
                const matchesSearch =
                    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    shortId(s.id).toLowerCase().includes(searchQuery.toLowerCase());
                const matchesGrade =
                    !gradeFilter || (s.batches || []).some((b) => b.grade === gradeFilter);
                return matchesSearch && matchesGrade;
            }),
        [students, searchQuery, gradeFilter],
    );

    const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
    const pageItems = filteredStudents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const avgScore = students.length
        ? Math.round(students.reduce((sum, s) => sum + (s.avgScore || 0), 0) / students.length)
        : 0;
    const totalTests = students.reduce((sum, s) => sum + (s.examsCompleted || 0), 0);

    return (
        <PageTransition>
            <PageShell
                title="Student Directory"
                icon={<Users size={20} />}
                actions={
                    <div className="flex items-center gap-3">
                        <div className="relative w-56">
                            <Search
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                size={18}
                            />
                            <input
                                className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 focus:bg-white dark:focus:bg-slate-900 focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm outline-none"
                                placeholder="Search students..."
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setPage(1);
                                }}
                            />
                        </div>
                        <Select
                            placeholder="All Grades"
                            data={gradeOptions}
                            value={gradeFilter}
                            onChange={(v) => {
                                setGradeFilter(v);
                                setPage(1);
                            }}
                            clearable
                            style={{ width: 140 }}
                        />
                    </div>
                }
            >
                <div className="flex-1 overflow-auto py-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6 px-6">
                        <StatCard
                            label="Total Students"
                            value={students.length}
                            hint="Across all batches"
                            icon={<Users size={20} />}
                        />
                        <StatCard
                            label="Class Average"
                            value={`${avgScore}%`}
                            hint="All exams, all students"
                            icon={<BarChart2 size={20} />}
                            delay={0.1}
                        />
                        <StatCard
                            label="Tests Completed"
                            value={totalTests}
                            hint="Total submissions"
                            icon={<CertificateBadge1 size={20} />}
                            delay={0.2}
                        />
                    </div>

                    <div className="mx-6 rounded-lg" style={{ border: "1px solid var(--border)", overflow: "hidden" }}>
                    <table className="w-full text-sm text-left border-collapse">
                        <thead className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider bg-[var(--surface)] border-b border-[var(--border)]">
                            <tr>
                                <th className="px-6 py-4 font-bold">Name</th>
                                <th className="px-6 py-4 font-bold">Grade</th>
                                <th className="px-6 py-4 font-bold">Subjects</th>
                                <th className="px-6 py-4 font-bold">Batch</th>
                                <th className="px-6 py-4 font-bold">Contact</th>
                                <th className="px-6 py-4 font-bold text-right">Avg Score</th>
                                <th className="px-6 py-4 font-bold text-right">
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                            {pageItems.map((student) => {
                                const batches = student.batches || [];
                                const grades = Array.from(new Set(batches.map((b) => b.grade).filter(Boolean)));
                                const subjects = Array.from(new Set(batches.map((b) => b.subject).filter(Boolean)));
                                return (
                                <tr
                                    key={student.id}
                                    className="hover:bg-[var(--surface)] transition-colors"
                                >
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0" style={{ backgroundColor: "#11224E", color: "#fff" }}>
                                                {(student.name || "S")[0]}
                                            </div>
                                            <span
                                                className="font-medium text-slate-900 dark:text-white cursor-pointer hover:text-sky-600 transition-colors"
                                                onClick={() =>
                                                    setSelectedStudentId(
                                                        student.id,
                                                    )
                                                }
                                            >
                                                {student.name}
                                            </span>
                                            <span className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5" style={{ fontFamily: "monospace", border: "1px solid #64748B66", color: "#64748B" }}>
                                                ID {shortId(student.id)}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-slate-500 dark:text-slate-400">
                                        {grades.join(", ") || "-"}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-1 flex-wrap">
                                            {subjects.length > 0 ? (
                                                subjects.map((s) => (
                                                    <span key={s} className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5" style={{ backgroundColor: "#11224E", color: "#fff" }}>
                                                        {s}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="text-sm text-slate-500">-</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-slate-500 dark:text-slate-400">
                                        {batches.map((b) => b.name).join(", ") || "-"}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <a href={`mailto:${student.email}`} title={student.email}>
                                                <Envelope1 size={15} className="text-slate-400 hover:text-sky-600" />
                                            </a>
                                            {student.phone && (
                                                <a href={`tel:${student.phone}`} title={student.phone}>
                                                    <Phone size={15} className="text-slate-400 hover:text-sky-600" />
                                                </a>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right font-medium text-slate-900 dark:text-white">
                                        {student.avgScore}%
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <Button
                                            variant="light"
                                            size="sm"
                                            className="text-[#11224E] hover:bg-slate-100 dark:border-slate-700 dark:text-white dark:hover:bg-slate-800"
                                            onClick={() => setSelectedStudentId(student.id)}
                                        >
                                            View Profile
                                        </Button>
                                    </td>
                                </tr>
                                );
                            })}
                            {pageItems.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-6 py-12 text-center text-slate-500"
                                    >
                                        No students currently enrolled.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                    </div>

                    {filteredStudents.length > 0 && (
                        <div className="flex items-center justify-between px-6 mt-3">
                            <p className="text-xs text-slate-500">
                                Showing {pageItems.length ? (page - 1) * PAGE_SIZE + 1 : 0}-
                                {(page - 1) * PAGE_SIZE + pageItems.length} of {filteredStudents.length} students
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
                                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => setPage(p)}
                                            className="text-sm font-medium rounded-lg w-8 h-8"
                                            style={{
                                                backgroundColor: p === page ? colors.primary : "transparent",
                                                color: p === page ? "#FFFFFF" : "#64748B",
                                            }}
                                        >
                                            {p}
                                        </button>
                                    ))}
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
