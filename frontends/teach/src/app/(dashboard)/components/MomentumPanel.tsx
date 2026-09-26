"use client";
import { useState } from "react";
import { TrendChart } from "@/components/charts/TrendChart";
import { CompareChart } from "@/components/charts/CompareChart";
import { formatCurrencyCompact } from "@/modules/teacher/components";

interface MomentumPanelProps {
    classesTrend: { date: string; classes: number }[];
    earningsTrend: { month: string; earnings: number }[];
}

/** One chart slot, two series behind a segmented switch, instead of two
 * always-on chart cards. */
export function MomentumPanel({ classesTrend, earningsTrend }: MomentumPanelProps) {
    const [view, setView] = useState<"classes" | "earnings">("classes");
    const tabs = [
        { id: "classes", label: "Classes, 14 days" },
        { id: "earnings", label: "Earnings, 6 months" },
    ] as const;

    return (
        <div>
            <div role="tablist" aria-label="Momentum" className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 text-xs font-semibold">
                {tabs.map((t) => (
                    <button
                        key={t.id}
                        role="tab"
                        type="button"
                        aria-selected={view === t.id}
                        onClick={() => setView(t.id)}
                        className={`rounded-md px-3 py-1.5 transition-colors ${
                            view === t.id ? "bg-[#11224E] text-white" : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>
            <div className="mt-4">
                {view === "classes" ? (
                    <TrendChart data={classesTrend} dataKey="date" series={[{ name: "classes", color: "ocean.6" }]} h={200} />
                ) : (
                    <CompareChart
                        data={earningsTrend}
                        dataKey="month"
                        series={[{ name: "earnings", color: "#F87B1B" }]}
                        h={200}
                        valueFormatter={(v) => formatCurrencyCompact(v)}
                    />
                )}
            </div>
        </div>
    );
}
