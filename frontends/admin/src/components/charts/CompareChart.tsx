"use client";

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from "recharts";
import { motion } from "motion/react";
import { resolveChartColor } from "@/lib/chartColors";

export interface CompareChartSeries {
    name: string;
    /** Mantine-style "colorName.shade" token (e.g. "ocean.9") or a real hex string. */
    color: string;
}

export interface CompareChartProps {
    data: Record<string, unknown>[];
    dataKey: string;
    series: CompareChartSeries[];
    h?: number;
    valueFormatter?: (value: number) => string;
    referenceLines?: { y: number; label: string; color: string }[];
}

/** Bar comparison chart - real recharts underneath (no Mantine), same
 * call-site shape every dashboard already uses. */
export function CompareChart({ data, dataKey, series, h = 260, valueFormatter, referenceLines }: CompareChartProps) {
    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, ease: "easeOut" }}>
            <ResponsiveContainer width="100%" height={h}>
                <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                    <XAxis dataKey={dataKey} tick={{ fontSize: 11, fill: "currentColor" }} className="text-slate-400" tickLine={false} axisLine={false} />
                    <YAxis
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-slate-400"
                        tickLine={false}
                        axisLine={false}
                        width={64}
                        tickFormatter={(v) => (valueFormatter ? valueFormatter(v) : String(v))}
                    />
                    <Tooltip
                        formatter={(v) => (valueFormatter ? valueFormatter(Number(v)) : String(v))}
                        cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                        contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", backgroundColor: "var(--surface-card)", color: "var(--foreground)", fontSize: 12 }}
                    />
                    {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} formatter={(name) => <span className="text-slate-600 dark:text-slate-300">{name}</span>} />}
                    {referenceLines?.map((rl) => (
                        <ReferenceLine key={rl.label} y={rl.y} stroke={resolveChartColor(rl.color)} strokeDasharray="4 4" label={{ value: rl.label, fontSize: 10, fill: resolveChartColor(rl.color) }} />
                    ))}
                    {series.map((s) => (
                        <Bar key={s.name} dataKey={s.name} name={s.name} fill={resolveChartColor(s.color)} radius={[6, 6, 0, 0]} maxBarSize={40} />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </motion.div>
    );
}
