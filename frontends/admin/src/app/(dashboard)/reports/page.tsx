"use client";
import { useMemo } from "react";
import useSWR from "swr";
import { BarChart2, Target3, CheckCircle1, UserMultiple4 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { colors } from "@/theme/tokens";
import { BatchPerformanceTable, type BatchPerformanceRow } from "./components/BatchPerformanceTable";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface ExamRow {
    courseTitle: string;
    maxScore: number;
    averageScore: number;
    submissionCount: number;
}

interface RollCallSession {
    batchName: string | null;
    total: number;
    attendanceRate: number;
}

export default function ReportsPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";

    // Cross-service by design (CLAUDE.md "Reports/Analytics - cross-cutting,
    // pulls from exam-service + attendance") - no dedicated reports endpoint,
    // this page aggregates the same two admin-facing endpoints the Exercises
    // and Attendance pages already use, just grouped by batch here instead
    // of listed flat.
    const { data: examsData, isLoading: examsLoading } = useSWR(
        token ? ["/teacher/exams", token] : null,
        swrFetcher,
    );
    const { data: attendanceData, isLoading: attendanceLoading } = useSWR(
        token ? ["/admin/roll-call", token] : null,
        swrFetcher,
    );

    const isLoading = examsLoading || attendanceLoading;
    const exams: ExamRow[] = examsData?.exams || [];
    const sessions: RollCallSession[] = attendanceData?.sessions || [];

    const batchRows: BatchPerformanceRow[] = useMemo(() => {
        const byBatch = new Map<string, { examCount: number; submissionCount: number; scoreSum: number; scoreWeight: number }>();
        for (const e of exams) {
            const name = e.courseTitle || "Unassigned";
            const entry = byBatch.get(name) || { examCount: 0, submissionCount: 0, scoreSum: 0, scoreWeight: 0 };
            entry.examCount += 1;
            entry.submissionCount += e.submissionCount;
            if (e.submissionCount > 0 && e.maxScore > 0) {
                entry.scoreSum += (e.averageScore / e.maxScore) * 100 * e.submissionCount;
                entry.scoreWeight += e.submissionCount;
            }
            byBatch.set(name, entry);
        }

        const attendanceByBatch = new Map<string, { sessionCount: number; rateSum: number }>();
        for (const s of sessions) {
            const name = s.batchName || "Unassigned";
            const entry = attendanceByBatch.get(name) || { sessionCount: 0, rateSum: 0 };
            entry.sessionCount += 1;
            entry.rateSum += s.attendanceRate;
            attendanceByBatch.set(name, entry);
        }

        const allBatchNames = new Set([...byBatch.keys(), ...attendanceByBatch.keys()]);
        return Array.from(allBatchNames).map((batchName) => {
            const ex = byBatch.get(batchName);
            const att = attendanceByBatch.get(batchName);
            return {
                batchName,
                examCount: ex?.examCount ?? 0,
                submissionCount: ex?.submissionCount ?? 0,
                avgScorePercent: ex && ex.scoreWeight > 0 ? Math.round(ex.scoreSum / ex.scoreWeight) : null,
                sessionCount: att?.sessionCount ?? 0,
                avgAttendanceRate: att && att.sessionCount > 0 ? Math.round(att.rateSum / att.sessionCount) : null,
            };
        }).sort((a, b) => a.batchName.localeCompare(b.batchName));
    }, [exams, sessions]);

    const overall = useMemo(() => {
        const gradedRows = batchRows.filter((r) => r.avgScorePercent !== null);
        const avgScore = gradedRows.length > 0
            ? Math.round(gradedRows.reduce((s, r) => s + (r.avgScorePercent || 0), 0) / gradedRows.length)
            : null;
        const attendedRows = batchRows.filter((r) => r.avgAttendanceRate !== null);
        const avgAttendance = attendedRows.length > 0
            ? Math.round(attendedRows.reduce((s, r) => s + (r.avgAttendanceRate || 0), 0) / attendedRows.length)
            : null;
        const totalExams = exams.length;
        const totalSessions = sessions.length;
        return { avgScore, avgAttendance, totalExams, totalSessions };
    }, [batchRows, exams, sessions]);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading reports...</p>
                ) : (
                    <div className="flex flex-col gap-5">
                        <StatStrip>
                            <StatCard
                                label="Overall Avg Score"
                                value={overall.avgScore !== null ? `${overall.avgScore}%` : "No data"}
                                hint="Across all graded batches"
                                icon={<Target3 size={20} />}
                                delay={0.05}
                            />
                            <StatCard
                                label="Overall Avg Attendance"
                                value={overall.avgAttendance !== null ? `${overall.avgAttendance}%` : "No data"}
                                hint="Across all roll-call sessions"
                                icon={<UserMultiple4 size={20} />}
                                delay={0.1}
                            />
                            <StatCard label="Exams Authored" value={overall.totalExams} hint="Across all batches" icon={<CheckCircle1 size={20} />} delay={0.15} />
                            <StatCard label="Roll-Call Sessions" value={overall.totalSessions} hint="Total recorded" icon={<BarChart2 size={20} />} delay={0.2} />
                        </StatStrip>

                        <div className="grid gap-6 items-start lg:grid-cols-[minmax(0,1fr)_280px]">
                            <div>
                                <p className="font-semibold mb-3" style={{ color: c.textPrimary }}>Performance by Batch</p>
                                <BatchPerformanceTable rows={batchRows} />
                            </div>
                            <aside className="rounded-2xl p-5 text-sm leading-relaxed" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}`, color: c.textMuted }}>
                                <p className="font-semibold mb-2" style={{ color: c.textPrimary }}>Coverage note</p>
                                Topic-level weak-point analysis needs exam questions tagged by topic, which exam-service does not have yet. This page reports score and attendance aggregates only.
                            </aside>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
