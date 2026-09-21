"use client";

import { useMemo } from "react";
import { CompareChart } from "@/components/charts/CompareChart";
import { colors } from "@/theme/tokens";
import type { AdminExam } from "../types";

/**
 * Avg score % per batch, graded tests only - real aggregation over
 * `/teacher/exams`'s admin-scoped rows, not fabricated telemetry.
 */
export function BatchPerformanceChart({ exams }: { exams: AdminExam[] }) {
    const data = useMemo(() => {
        const byBatch = new Map<string, { total: number; count: number }>();
        for (const e of exams) {
            if (e.submissionCount === 0 || e.maxScore === 0) continue;
            const pct = (e.averageScore / e.maxScore) * 100;
            const entry = byBatch.get(e.courseTitle) || { total: 0, count: 0 };
            entry.total += pct;
            entry.count += 1;
            byBatch.set(e.courseTitle, entry);
        }
        return Array.from(byBatch.entries())
            .map(([batch, { total, count }]) => ({ batch, "Avg Score %": Math.round(total / count) }))
            .sort((a, b) => b["Avg Score %"] - a["Avg Score %"]);
    }, [exams]);

    if (data.length === 0) {
        return (
            <div className="rounded-2xl border p-8 text-center text-sm" style={{ borderColor: colors.border, color: colors.textMuted }}>
                No graded submissions yet - batch performance appears here once students start submitting.
            </div>
        );
    }

    return (
        <CompareChart
            data={data}
            dataKey="batch"
            series={[{ name: "Avg Score %", color: colors.primary }]}
            valueFormatter={(v) => `${v}%`}
        />
    );
}
