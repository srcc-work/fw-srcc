"use client";
import { useMemo, useState } from "react";
import { IconSearch, IconUsersGroup, IconTrophy, IconChartBar, IconMail, IconPhone } from "@tabler/icons-react";
import { Button, Badge, SimpleGrid, Paper, Select, Group, Pagination, Text, Avatar } from "@mantine/core";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { StudentProfileModal } from "@/components/StudentProfileModal";
import { StatCard } from "@/components/ui/StatCard";
import { shortId } from "@/lib/shortId";

const Search = (p: any) => <IconSearch {...p} />;
const Users = (p: any) => <IconUsersGroup {...p} />;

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
                    <Group gap="sm">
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
                            size="sm"
                            w={140}
                        />
                    </Group>
                }
            >
                <div className="flex-1 overflow-auto py-6">
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md" mb="lg" px="24px">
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
                            icon={<IconChartBar size={20} />}
                            delay={0.1}
                        />
                        <StatCard
                            label="Tests Completed"
                            value={totalTests}
                            hint="Total submissions"
                            icon={<IconTrophy size={20} />}
                            delay={0.2}
                        />
                    </SimpleGrid>

                    <Paper mx="24px" radius="lg" style={{ border: "1px solid var(--border)", overflow: "hidden" }}>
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
                                            <Avatar size="sm" radius="xl" color="ocean">
                                                {(student.name || "S")[0]}
                                            </Avatar>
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
                                            <Badge variant="outline" color="gray" size="xs" style={{ fontFamily: "monospace" }}>
                                                ID {shortId(student.id)}
                                            </Badge>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-slate-500 dark:text-slate-400">
                                        {grades.join(", ") || "-"}
                                    </td>
                                    <td className="px-6 py-4">
                                        <Group gap={4}>
                                            {subjects.length > 0 ? (
                                                subjects.map((s) => (
                                                    <Badge key={s} size="sm" variant="light" color="ocean">
                                                        {s}
                                                    </Badge>
                                                ))
                                            ) : (
                                                <Text size="sm" c="dimmed">-</Text>
                                            )}
                                        </Group>
                                    </td>
                                    <td className="px-6 py-4 text-slate-500 dark:text-slate-400">
                                        {batches.map((b) => b.name).join(", ") || "-"}
                                    </td>
                                    <td className="px-6 py-4">
                                        <Group gap="xs">
                                            <a href={`mailto:${student.email}`} title={student.email}>
                                                <IconMail size={15} className="text-slate-400 hover:text-sky-600" />
                                            </a>
                                            {student.phone && (
                                                <a href={`tel:${student.phone}`} title={student.phone}>
                                                    <IconPhone size={15} className="text-slate-400 hover:text-sky-600" />
                                                </a>
                                            )}
                                        </Group>
                                    </td>
                                    <td className="px-6 py-4 text-right font-medium text-slate-900 dark:text-white">
                                        {student.avgScore}%
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <Button
                                            variant="light"
                                            size="sm"
                                            className="text-sky-600 hover:bg-sky-50 dark:border-sky-900 dark:text-sky-400 dark:hover:bg-sky-900/20"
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
                    </Paper>

                    {filteredStudents.length > 0 && (
                        <Group justify="space-between" px="24px" mt="md">
                            <Text size="xs" c="dimmed">
                                Showing {pageItems.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
                                {(page - 1) * PAGE_SIZE + pageItems.length} of {filteredStudents.length} students
                            </Text>
                            {totalPages > 1 && (
                                <Pagination total={totalPages} value={page} onChange={setPage} size="sm" />
                            )}
                        </Group>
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
