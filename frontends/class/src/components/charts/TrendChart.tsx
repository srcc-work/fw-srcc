"use client";

import type { ComponentType } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine, ResponsiveContainer } from "recharts";
import { motion } from "motion/react";
import { resolveChartColor } from "@/lib/chartColors";

export interface TrendChartSeries {
    name: string;
    /** Mantine-style "colorName.shade" token (e.g. "ocean.6") or a real hex string. */
    color: string;
}

export interface TrendChartProps {
    data: Record<string, unknown>[];
    dataKey: string;
    series: TrendChartSeries[];
    h?: number;
    valueFormatter?: (value: number) => string;
    unit?: string;
    xAxisLabel?: string;
    yAxisLabel?: string;
    referenceLines?: { y: number; label: string; color: string }[];
    withDots?: boolean;
    withLegend?: boolean;
    /** Custom tooltip renderer (recharts' own `Tooltip content` prop) - used
     * where the default "value + unit" tooltip isn't enough context. */
    tooltipContent?: ComponentType<any>;
}

/** Trend-over-time area chart - real recharts underneath (no Mantine),
 * same call-site shape (`series: {name, color}[]`, `referenceLines`,
 * `valueFormatter`) every dashboard already uses. */
export function TrendChart({
    data,
    dataKey,
    series,
    h = 280,
    valueFormatter,
    unit,
    xAxisLabel,
    yAxisLabel,
    referenceLines,
    withDots = true,
    withLegend = false,
    tooltipContent,
}: TrendChartProps) {
    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, ease: "easeOut" }}>
            <ResponsiveContainer width="100%" height={h}>
                <AreaChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: xAxisLabel ? 16 : 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
                    <XAxis
                        dataKey={dataKey}
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-slate-400"
                        tickLine={false}
                        axisLine={{ stroke: "currentColor", className: "text-slate-200 dark:text-slate-800" } as any}
                        label={xAxisLabel ? { value: xAxisLabel, position: "insideBottom", offset: -8, fontSize: 11 } : undefined}
                    />
                    <YAxis
                        tick={{ fontSize: 11, fill: "currentColor" }}
                        className="text-slate-400"
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        allowDecimals={false}
                        tickFormatter={(v) => (valueFormatter ? valueFormatter(v) : `${v}${unit ?? ""}`)}
                        label={yAxisLabel ? { value: yAxisLabel, angle: -90, position: "insideLeft", fontSize: 11 } : undefined}
                    />
                    {tooltipContent ? (
                        <Tooltip content={tooltipContent as any} />
                    ) : (
                        <Tooltip
                            formatter={(v) => (valueFormatter ? valueFormatter(Number(v)) : `${v}${unit ?? ""}`)}
                            contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", backgroundColor: "var(--surface-card)", color: "var(--foreground)", fontSize: 12 }}
                        />
                    )}
                    {withLegend && <Legend wrapperStyle={{ fontSize: 12 }} />}
                    {referenceLines?.map((rl) => (
                        <ReferenceLine key={rl.label} y={rl.y} stroke={resolveChartColor(rl.color)} strokeDasharray="4 4" label={{ value: rl.label, fontSize: 10, fill: resolveChartColor(rl.color) }} />
                    ))}
                    {series.map((s) => {
                        const color = resolveChartColor(s.color);
                        return (
                            <Area
                                key={s.name}
                                type="monotone"
                                dataKey={s.name}
                                name={s.name}
                                stroke={color}
                                strokeWidth={2}
                                fill={color}
                                fillOpacity={0.14}
                                dot={withDots ? { r: 3, fill: color, strokeWidth: 0 } : false}
                                activeDot={{ r: 5 }}
                            />
                        );
                    })}
                </AreaChart>
            </ResponsiveContainer>
        </motion.div>
    );
}
