"use client";

import { StatCard } from "@/components/ui/StatCard";
import { FileTextMultiple, DoubleCheckMark, BarChart2, ClockThree } from "@/lib/navIcons";
import type { AdminExam } from "../types";

export function TestSeriesKpis({ exams }: { exams: AdminExam[] }) {
    const total = exams.length;

    const withRoster = exams.filter((e) => e.rosterSize > 0);
    const avgSubmissionRate = withRoster.length
        ? Math.round(withRoster.reduce((sum, e) => sum + (e.submissionRate ?? 0), 0) / withRoster.length)
        : 0;
    const totalSubmissions = exams.reduce((sum, e) => sum + e.submissionCount, 0);

    const graded = exams.filter((e) => e.submissionCount > 0 && e.maxScore > 0);
    const avgScorePct = graded.length
        ? Math.round(graded.reduce((sum, e) => sum + (e.averageScore / e.maxScore) * 100, 0) / graded.length)
        : 0;

    const draftCount = exams.filter((e) => e.status === "DRAFT").length;

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
                label="Tests Scheduled"
                value={total}
                hint={`${exams.filter((e) => e.status === "PUBLISHED").length} published, ${draftCount} draft`}
                icon={<FileTextMultiple size={20} />}
            />
            <StatCard
                label="Avg Submission Rate"
                value={`${avgSubmissionRate}%`}
                hint={`${totalSubmissions} submissions across ${withRoster.length} rostered tests`}
                icon={<DoubleCheckMark size={20} />}
            />
            <StatCard
                label="Avg Score"
                value={`${avgScorePct}%`}
                hint={`Across ${graded.length} graded tests`}
                icon={<BarChart2 size={20} />}
            />
            <StatCard
                label="Awaiting Publish"
                value={draftCount}
                hint="Drafts not yet live to students"
                icon={<ClockThree size={20} />}
            />
        </div>
    );
}
