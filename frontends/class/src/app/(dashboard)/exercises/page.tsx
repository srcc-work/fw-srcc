"use client";

import { Paged } from "@/components/ui/Pager";
import React, { useMemo, useState } from "react";
import { useStudent, ExamItem } from "@/modules/student/StudentContext";
import { useRouter } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { TextInput, SegmentedControl } from "@/components/ui/FormFields";
import { Pencil1 as IconClipboardList, Search1 as IconSearch } from "@tailgrids/icons";
import { ExerciseRow } from "./components/ExerciseRow";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import { EmptyState } from "@/components/ui/EmptyState";

export default function Page() {
    const { exams } = useStudent();
    const router = useRouter();

    const handleTakeExam = (id: string) => router.push(`/take-exam/${id}`);
    const handleViewResult = (id: string) => router.push(`/take-exam/${id}?review=1`);

    return <Exercises exams={exams} onTakeExam={handleTakeExam} onViewResult={handleViewResult} />;
}

type StatusFilter = "ALL" | "PENDING" | "COMPLETED" | "MISSED";

const GROUPS: { key: string; title: string; match: (e: ExamItem) => boolean }[] = [
    { key: "todo", title: "To do", match: (e) => e.status === "AVAILABLE" || !e.status },
    { key: "scheduled", title: "Opens later", match: (e) => e.status === "SCHEDULED" },
    { key: "done", title: "Completed", match: (e) => e.status === "COMPLETED" },
    { key: "missed", title: "Missed", match: (e) => e.status === "MISSED" },
];

function Exercises({
    exams,
    onTakeExam,
    onViewResult,
}: {
    exams: ExamItem[];
    onTakeExam: (id: string) => void;
    onViewResult: (subId: string) => void;
}) {
    useHighlightFromQuery("exam");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

    const completedCount = exams.filter((e) => e.status === "COMPLETED").length;
    const completionPct = exams.length > 0 ? Math.round((completedCount / exams.length) * 100) : 0;

    const nextDeadline = useMemo(
        () =>
            exams
                .filter((e) => e.status === "AVAILABLE" && e.endTime)
                .sort((a, b) => new Date(a.endTime!).getTime() - new Date(b.endTime!).getTime())[0],
        [exams],
    );

    const daysUntil = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));

    const filtered = exams.filter((e) => {
        if (search && !e.title.toLowerCase().includes(search.toLowerCase())) return false;
        if (statusFilter === "PENDING") return e.status === "AVAILABLE";
        if (statusFilter === "COMPLETED") return e.status === "COMPLETED";
        if (statusFilter === "MISSED") return e.status === "MISSED";
        return true;
    });

    const groups = GROUPS.map((g) => ({ ...g, items: filtered.filter(g.match) })).filter((g) => g.items.length > 0);

    return (
        <PageTransition>
            <PageShell>
                <SubNavbar
                    actions={
                        <TextInput
                            placeholder="Search exercises..."
                            leftSection={<IconSearch size={14} />}
                            value={search}
                            onChange={setSearch}
                            style={{ width: 220 }}
                        />
                    }
                />
                <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 sm:p-6">
                    {exams.length > 0 && (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-4 sm:min-w-[22rem]">
                                <p className="text-3xl font-bold tabular-nums text-[#11224E] dark:text-white">{completionPct}%</p>
                                <div className="flex-1">
                                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div className="h-full rounded-full bg-[#F87B1B]" style={{ width: `${completionPct}%` }} />
                                    </div>
                                    <p className="mt-1.5 text-xs text-slate-500">
                                        {completedCount} of {exams.length} attempted
                                    </p>
                                </div>
                            </div>
                            <p className="text-sm text-slate-500">
                                {nextDeadline ? (
                                    <>
                                        <span className="font-semibold text-[#11224E] dark:text-white">{nextDeadline.title}</span> is due in{" "}
                                        {daysUntil(nextDeadline.endTime!)} day{daysUntil(nextDeadline.endTime!) === 1 ? "" : "s"}
                                    </>
                                ) : (
                                    "No upcoming deadlines"
                                )}
                            </p>
                        </div>
                    )}

                    <SegmentedControl
                        value={statusFilter}
                        onChange={(v) => setStatusFilter(v as StatusFilter)}
                        data={[
                            { label: "All", value: "ALL" },
                            { label: "Pending", value: "PENDING" },
                            { label: "Completed", value: "COMPLETED" },
                            { label: "Missed", value: "MISSED" },
                        ]}
                    />

                    {groups.length === 0 ? (
                        <EmptyState
                            icon={<IconClipboardList size={32} />}
                            title={exams.length === 0 ? "No active exercises" : "No exercises match this filter"}
                            description={exams.length === 0 ? "Your teachers will assign tests here." : "Try a different tab or search term."}
                        />
                    ) : (
                        groups.map((g) => (
                            <section key={g.key}>
                                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">
                                    {g.title} <span className="ml-1 font-normal text-slate-400">{g.items.length}</span>
                                </h2>
                                <Paged rows={g.items} size={10}>{(shown) => (
                                <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                                    {shown.map((exam) => (
                                        <ExerciseRow key={exam.id} exam={exam} onTakeExam={onTakeExam} onViewResult={onViewResult} />
                                    ))}
                                </ul>
                                )}</Paged>
                            </section>
                        ))
                    )}
                </div>
            </PageShell>
        </PageTransition>
    );
}
