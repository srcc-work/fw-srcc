"use client";

import { useMemo, useState } from "react";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { Tabs } from "@/components/ui/FormFields";
import { Pencil1, Trash1, ClockThree, Shield1Check } from "@tailgrids/icons";
import { deriveLifecycle, type AdminExam, type TestLifecycle } from "../types";

const LIFECYCLE_LABEL: Record<TestLifecycle, string> = {
    DRAFT: "Draft",
    SCHEDULED: "Scheduled",
    LIVE: "Live Now",
    COMPLETED: "Completed",
    ARCHIVED: "Archived",
};

const LIFECYCLE_TONE: Record<TestLifecycle, ChipTone> = {
    DRAFT: "warning",
    SCHEDULED: "info",
    LIVE: "success",
    COMPLETED: "neutral",
    ARCHIVED: "neutral",
};

const TABS: { value: TestLifecycle | "ALL"; label: string }[] = [
    { value: "ALL", label: "All Tests" },
    { value: "LIVE", label: "Live Now" },
    { value: "SCHEDULED", label: "Scheduled" },
    { value: "DRAFT", label: "Draft" },
    { value: "COMPLETED", label: "Completed" },
];

export function TestLedgerTable({
    exams,
    onEdit,
    onDelete,
}: {
    exams: AdminExam[];
    onEdit: (exam: AdminExam) => void;
    onDelete: (exam: AdminExam) => void;
}) {
    const [tab, setTab] = useState<TestLifecycle | "ALL">("ALL");

    const withLifecycle = useMemo(
        () => exams.map((e) => ({ exam: e, lifecycle: deriveLifecycle(e) })),
        [exams],
    );

    const counts = useMemo(() => {
        const c: Record<string, number> = { ALL: withLifecycle.length };
        for (const { lifecycle } of withLifecycle) c[lifecycle] = (c[lifecycle] || 0) + 1;
        return c;
    }, [withLifecycle]);

    const filtered = tab === "ALL" ? withLifecycle : withLifecycle.filter((r) => r.lifecycle === tab);
    const rows = filtered.map((r) => r.exam);

    const columns: ManagementTableColumn<AdminExam>[] = [
        {
            key: "title",
            label: "Test Series Identification",
            render: (e) => (
                <div className="flex flex-col">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{e.title}</span>
                    <span className="text-xs text-slate-500">{e.questionCount} questions · {e.maxScore} pts max</span>
                </div>
            ),
        },
        {
            key: "batch",
            label: "Batch Cohort",
            render: (e) => <span className="text-sm text-slate-700 dark:text-slate-300">{e.courseTitle}</span>,
        },
        {
            key: "subject",
            label: "Subject",
            render: (e) => <span className="text-sm text-slate-700 dark:text-slate-300">{e.subject || "-"}</span>,
        },
        {
            key: "faculty",
            label: "Faculty Author",
            render: (e) => <span className="text-sm text-slate-700 dark:text-slate-300">{e.teacherName || "Unassigned"}</span>,
        },
        {
            key: "duration",
            label: "Duration",
            render: (e) => (
                <div className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {e.durationMinutes ? <ClockThree size={14} /> : <Shield1Check size={14} />}
                    {e.durationMinutes ? `${e.durationMinutes}m` : "Untimed"}
                </div>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (e) => {
                const lc = deriveLifecycle(e);
                return <Chip tone={LIFECYCLE_TONE[lc]}>{LIFECYCLE_LABEL[lc]}</Chip>;
            },
        },
        {
            key: "submissions",
            label: "Submissions",
            render: (e) => (
                <span className="text-sm text-slate-700 dark:text-slate-300">
                    {e.submissionCount}{e.rosterSize > 0 ? ` / ${e.rosterSize}` : ""}
                    {e.submissionRate !== null && <span className="text-xs text-slate-500"> ({e.submissionRate}%)</span>}
                </span>
            ),
        },
        {
            key: "avgScore",
            label: "Avg Score",
            render: (e) => (
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {e.submissionCount > 0 ? `${e.averageScore} / ${e.maxScore}` : "-"}
                </span>
            ),
        },
    ];

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-base font-bold text-[#11224E] dark:text-white">Master Examination Ledger</h2>
                <Tabs
                    value={tab}
                    onChange={(v) => setTab(v as TestLifecycle | "ALL")}
                    items={TABS.map((t) => ({ ...t, label: `${t.label} (${counts[t.value] || 0})` }))}
                />
            </div>
            <ManagementTable
                rows={rows}
                columns={columns}
                getId={(e) => e.id}
                getSearchText={(e) => `${e.title} ${e.courseTitle} ${e.subject ?? ""} ${e.teacherName ?? ""}`}
                searchPlaceholder="Search tests, batches, faculty..."
                emptyMessage="No tests in this state."
                renderActions={(e) => (
                    <div className="flex items-center gap-1">
                        <button type="button" onClick={() => onEdit(e)} className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600" aria-label="Edit">
                            <Pencil1 size={16} />
                        </button>
                        <button type="button" onClick={() => onDelete(e)} className="rounded-lg p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950 text-rose-600" aria-label="Delete">
                            <Trash1 size={16} />
                        </button>
                    </div>
                )}
            />
        </div>
    );
}
