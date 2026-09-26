"use client";
import { useState } from "react";
import { UserMultiple4, Hat1, FileTextMultiple, CheckCircle1, Wallet2 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Chip, PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { TrendChart } from "@/components/charts/TrendChart";
import { CompareChart } from "@/components/charts/CompareChart";
import { LiveScheduleViewer } from "@/components/LiveScheduleViewer";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

type ChartView = "classes" | "revenue" | "compare";
const CHART_VIEWS: { key: ChartView; label: string }[] = [
    { key: "classes", label: "Classes held" },
    { key: "revenue", label: "Revenue" },
    { key: "compare", label: "Vs average" },
];

export default function AdminDashboardPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [view, setView] = useState<ChartView>("classes");
    const { data, isLoading } = useSWR(
        session ? ["/admin/dashboard-stats", session.access_token] : null,
        swrFetcher,
    );

    const stats = data?.stats;
    const card = { backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` };
    const avgRevenue =
        data?.revenueTrend?.length > 0
            ? data.revenueTrend.reduce((sum: number, d: any) => sum + (d.Revenue || 0), 0) / data.revenueTrend.length
            : 0;

    return (
        <div className="w-full">
            <div className="p-6 max-w-[1400px] mx-auto w-full space-y-5">
                <div className="flex items-end justify-between gap-3 flex-wrap">
                    <div>
                        <h3 className="text-xl font-semibold" style={{ color: c.textPrimary }}>Platform overview</h3>
                        <p className="text-sm" style={{ color: c.textMuted }}>
                            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                            {stats ? ` · ${stats.upcomingClasses} classes in the next 7 days` : ""}
                        </p>
                    </div>
                </div>

                {isLoading || !stats ? (
                    <div className="flex items-center justify-center py-[120px]">
                        <div className="w-8 h-8 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#11224E] dark:border-t-slate-300 animate-spin" />
                    </div>
                ) : (
                    <>
                        <StatStrip minCell={170}>
                            <StatCard
                                label="Revenue (6 mo)"
                                value={`₹${stats.totalRevenue.toLocaleString("en-IN")}`}
                                hint={stats.pendingRevenue > 0 ? `₹${stats.pendingRevenue.toLocaleString("en-IN")} pending` : "Nothing pending"}
                                icon={<Wallet2 />}
                            />
                            <StatCard label="Students" value={stats.totalStudents} hint="Total enrolled" icon={<UserMultiple4 />} />
                            <StatCard label="Teachers" value={stats.totalTeachers} hint="On platform" icon={<Hat1 />} />
                            <StatCard label="Active batches" value={stats.activeBatches} hint="Approved & running" icon={<FileTextMultiple />} />
                            <StatCard label="Completed" value={stats.completedRecently} hint="Classes, last 14 days" icon={<CheckCircle1 />} />
                        </StatStrip>

                        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
                            {/* Main column: one chart panel, three views */}
                            <div className="rounded-2xl p-5 min-w-0" style={card}>
                                <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                                    <h4 className="text-base font-semibold" style={{ color: c.textPrimary }}>Trends</h4>
                                    <div role="tablist" className="inline-flex rounded-full p-0.5" style={{ backgroundColor: c.surface, border: `1px solid ${c.border}` }}>
                                        {CHART_VIEWS.map((v) => (
                                            <button
                                                key={v.key}
                                                role="tab"
                                                aria-selected={view === v.key}
                                                type="button"
                                                onClick={() => setView(v.key)}
                                                className="px-3.5 py-1 text-xs font-semibold rounded-full transition-colors"
                                                style={{
                                                    backgroundColor: view === v.key ? colors.primary : "transparent",
                                                    color: view === v.key ? "#FFFFFF" : c.textMuted,
                                                }}
                                            >
                                                {v.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {view === "classes" &&
                                    (data.classesTrend?.some((d: any) => d.Classes > 0) ? (
                                        <TrendChart data={data.classesTrend} dataKey="date" series={[{ name: "Classes", color: "#11224E" }]} h={340} />
                                    ) : (
                                        <EmptyChart c={c} text="No classes scheduled in this window." />
                                    ))}
                                {view === "revenue" &&
                                    (data.revenueTrend?.length > 0 ? (
                                        <TrendChart data={data.revenueTrend} dataKey="month" series={[{ name: "Revenue", color: "#F87B1B" }]} h={340} />
                                    ) : (
                                        <EmptyChart c={c} text="No revenue recorded yet." />
                                    ))}
                                {view === "compare" && (
                                    <CompareChart
                                        data={data.revenueTrend}
                                        dataKey="month"
                                        series={[{ name: "Revenue", color: "#11224E" }]}
                                        h={340}
                                        valueFormatter={(v) => `₹${v.toLocaleString("en-IN")}`}
                                        referenceLines={avgRevenue > 0 ? [{ y: avgRevenue, label: "Trailing Avg", color: "#F87B1B" }] : undefined}
                                    />
                                )}
                            </div>

                            {/* Right rail: batch mix, latest collections */}
                            <div className="flex flex-col gap-5 min-w-0">
                                <div className="rounded-2xl p-5" style={card}>
                                    <h4 className="text-sm font-semibold mb-3" style={{ color: c.textPrimary }}>Active batches by subject</h4>
                                    {data.batchesBySubject?.length > 0 ? (
                                        <ul className="flex flex-col gap-2.5">
                                            {data.batchesBySubject.map((d: any) => {
                                                const max = data.batchesBySubject[0].value;
                                                return (
                                                    <li key={d.name} className="grid grid-cols-[110px_1fr_auto] items-center gap-3">
                                                        <span className="text-sm truncate" style={{ color: c.textPrimary }}>{d.name}</span>
                                                        <span className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: c.border }}>
                                                            <span className="block h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, backgroundColor: colors.primary }} />
                                                        </span>
                                                        <span className="text-sm font-semibold tabular-nums" style={{ color: c.textPrimary }}>{d.value}</span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    ) : (
                                        <p className="text-sm" style={{ color: c.textMuted }}>No active batches yet.</p>
                                    )}
                                </div>

                                <div className="rounded-2xl p-5" style={card}>
                                    <h4 className="text-sm font-semibold mb-3" style={{ color: c.textPrimary }}>Latest fee collections</h4>
                                    {data.recentFeeCollections?.length > 0 ? (
                                        <ul className="flex flex-col">
                                            {data.recentFeeCollections.map((p: any, i: number) => (
                                                <li
                                                    key={p.id}
                                                    className="flex items-center justify-between gap-3 py-2.5"
                                                    style={{ borderTop: i === 0 ? undefined : `1px solid ${c.border}` }}
                                                >
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-medium truncate" style={{ color: c.textPrimary }}>{p.studentName}</p>
                                                        <p className="text-xs" style={{ color: c.textMuted }}>
                                                            {new Date(p.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                                        </p>
                                                    </div>
                                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                                        <span className="text-sm font-semibold tabular-nums" style={{ color: c.textPrimary }}>
                                                            ₹{p.amount.toLocaleString("en-IN")}
                                                        </span>
                                                        <Chip tone={PAYMENT_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip>
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-sm" style={{ color: c.textMuted }}>No fee payments yet.</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        <section className="pt-2">
                            <h4 className="text-base font-semibold mb-3" style={{ color: c.textPrimary }}>Today&apos;s operations</h4>
                            <LiveScheduleViewer />
                        </section>
                    </>
                )}
            </div>
        </div>
    );
}

function EmptyChart({ c, text }: { c: { textMuted: string }; text: string }) {
    return (
        <div className="flex items-center justify-center" style={{ height: 340 }}>
            <p className="text-sm" style={{ color: c.textMuted }}>{text}</p>
        </div>
    );
}
