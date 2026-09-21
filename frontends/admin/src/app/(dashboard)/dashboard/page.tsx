"use client";
import { DashboardSquare1, UserMultiple4, Hat1, CalendarTime, FileTextMultiple, CheckCircle1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard } from "@/components/ui/StatCard";
import { Chip, PAYMENT_STATUS_TONE } from "@/components/ui/Chip";
import { TrendChart } from "@/components/charts/TrendChart";
import { CompareChart } from "@/components/charts/CompareChart";
import { LiveScheduleViewer } from "@/components/LiveScheduleViewer";
import { colors } from "@/theme/tokens";
import { resolveChartColor } from "@/lib/chartColors";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const SUBJECT_COLORS = ["ocean.6", "teal.6", "cyan.6", "indigo.6", "grape.6", "yellow.6"];

export default function AdminDashboardPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const { data, isLoading } = useSWR(
        session ? ["/admin/dashboard-stats", session.access_token] : null,
        swrFetcher,
    );

    const stats = data?.stats;

    return (
        <div className="w-full">
            <div className="min-h-full">
                <div className="p-6 max-w-[1400px] mx-auto w-full space-y-6">
                    <div>
                        <h3 className="text-xl font-semibold" style={{ color: c.textPrimary }}>
                            Platform overview
                        </h3>
                        <p className="text-sm" style={{ color: c.textMuted }}>
                            {new Date().toLocaleDateString("en-US", {
                                weekday: "long",
                                month: "long",
                                day: "numeric",
                            })}
                        </p>
                    </div>

                    {isLoading || !stats ? (
                        <div className="flex items-center justify-center py-[120px]">
                            <div className="w-8 h-8 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#11224E] dark:border-t-slate-300 animate-spin" />
                        </div>
                    ) : (
                        <>
                            <div
                                className="rounded-2xl p-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4"
                                style={{ backgroundColor: colors.primary }}
                            >
                                <div>
                                    <span className="text-sm font-medium text-white/70">Revenue - last 6 months</span>
                                    <div className="text-4xl font-bold text-white mt-1">
                                        ₹{stats.totalRevenue.toLocaleString("en-IN")}
                                    </div>
                                    {stats.pendingRevenue > 0 && (
                                        <span className="text-sm text-white/70">
                                            ₹{stats.pendingRevenue.toLocaleString("en-IN")} pending collection
                                        </span>
                                    )}
                                </div>
                                {data.revenueTrend?.length > 0 && (
                                    <div className="w-full sm:w-[320px]">
                                        <TrendChart
                                            data={data.revenueTrend}
                                            dataKey="month"
                                            series={[{ name: "Revenue", color: "#F87B1B" }]}
                                            h={90}
                                            withDots={false}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <StatCard
                                    label="Total Students"
                                    value={stats.totalStudents}
                                    hint="Total enrolled"
                                    icon={<UserMultiple4 size={20} />}
                                    delay={0.05}
                                />
                                <StatCard
                                    label="Total Teachers"
                                    value={stats.totalTeachers}
                                    hint="On platform"
                                    icon={<Hat1 size={20} />}
                                    delay={0.1}
                                />
                                <StatCard
                                    label="Active Batches"
                                    value={stats.activeBatches}
                                    hint="Approved & running"
                                    icon={<FileTextMultiple size={20} />}
                                    delay={0.15}
                                />
                                <StatCard
                                    label="Completed Recently"
                                    value={stats.completedRecently}
                                    hint="Last 14 days"
                                    icon={<CheckCircle1 size={20} />}
                                    delay={0.2}
                                />
                            </div>

                            <LiveScheduleViewer />

                            <div className="flex items-center gap-1.5 text-xs" style={{ color: c.textMuted }}>
                                <CalendarTime size={14} />
                                <span>{stats.upcomingClasses} classes in the next 7 days</span>
                            </div>

                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                                <div className="rounded-xl p-5" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                    <div className="flex items-center justify-between mb-2.5">
                                        <h4 className="text-base font-semibold" style={{ color: c.textPrimary }}>
                                            Classes Held - Last 14 Days
                                        </h4>
                                        <div className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: colors.primary }} />
                                            <span className="text-xs" style={{ color: c.textMuted }}>Live Classes</span>
                                        </div>
                                    </div>
                                    {data.classesTrend?.some((d: any) => d.Classes > 0) ? (
                                        <TrendChart
                                            data={data.classesTrend}
                                            dataKey="date"
                                            series={[{ name: "Classes", color: "ocean.6" }]}
                                            h={280}
                                        />
                                    ) : (
                                        <div className="flex items-center justify-center" style={{ height: 280 }}>
                                            <p className="text-sm" style={{ color: c.textMuted }}>
                                                No classes scheduled in this window.
                                            </p>
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-xl p-5" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                    <h4 className="text-base font-semibold mb-4" style={{ color: c.textPrimary }}>
                                        Active Batches by Subject
                                    </h4>
                                    {data.batchesBySubject?.length > 0 ? (
                                        <div className="flex flex-col justify-center gap-4" style={{ height: 280 }}>
                                            {data.batchesBySubject.map((d: any, i: number) => {
                                                const max = data.batchesBySubject[0].value;
                                                const hex = resolveChartColor(SUBJECT_COLORS[i % SUBJECT_COLORS.length]);
                                                return (
                                                    <div key={d.name}>
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-sm font-medium" style={{ color: c.textPrimary }}>{d.name}</span>
                                                            <span className="text-sm font-bold" style={{ color: hex }}>{d.value}</span>
                                                        </div>
                                                        <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: isDarkTrack(colorScheme) }}>
                                                            <div
                                                                className="h-full rounded-full transition-[width] duration-300"
                                                                style={{ width: `${(d.value / max) * 100}%`, backgroundColor: hex }}
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-center" style={{ height: 280 }}>
                                            <p className="text-sm" style={{ color: c.textMuted }}>
                                                No active batches yet.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="rounded-xl p-5" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                <h4 className="text-base font-semibold" style={{ color: c.textPrimary }}>
                                    Revenue Comparison - Last 6 Months
                                </h4>
                                <p className="text-xs mb-2.5" style={{ color: c.textMuted }}>
                                    Monthly revenue vs. trailing average
                                </p>
                                <CompareChart
                                    data={data.revenueTrend}
                                    dataKey="month"
                                    series={[{ name: "Revenue", color: "ocean.9" }]}
                                    h={260}
                                    valueFormatter={(v) => `₹${v.toLocaleString("en-IN")}`}
                                    referenceLines={
                                        data.revenueTrend?.length > 0
                                            ? [{
                                                  y:
                                                      data.revenueTrend.reduce((sum: number, d: any) => sum + (d.Revenue || 0), 0) /
                                                      data.revenueTrend.length,
                                                  label: "Trailing Avg",
                                                  color: "coral.5",
                                              }]
                                            : undefined
                                    }
                                />
                            </div>

                            <div className="rounded-xl overflow-hidden" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                <div className="px-5 py-4">
                                    <h4 className="text-base font-semibold" style={{ color: c.textPrimary }}>
                                        Recent Fee Collections
                                    </h4>
                                </div>
                                {data.recentFeeCollections?.length > 0 ? (
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr style={{ borderTop: `1px solid ${c.border}`, borderBottom: `1px solid ${c.border}` }}>
                                                <th className="text-left font-medium px-5 py-2.5" style={{ color: c.textMuted }}>Student</th>
                                                <th className="text-left font-medium px-5 py-2.5" style={{ color: c.textMuted }}>Amount</th>
                                                <th className="text-left font-medium px-5 py-2.5" style={{ color: c.textMuted }}>Status</th>
                                                <th className="text-left font-medium px-5 py-2.5" style={{ color: c.textMuted }}>Date</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {data.recentFeeCollections.map((p: any) => (
                                                <tr key={p.id} style={{ borderBottom: `1px solid ${c.border}` }}>
                                                    <td className="px-5 py-2.5" style={{ color: c.textPrimary }}>{p.studentName}</td>
                                                    <td className="px-5 py-2.5" style={{ color: c.textPrimary }}>₹{p.amount.toLocaleString("en-IN")}</td>
                                                    <td className="px-5 py-2.5">
                                                        <Chip tone={PAYMENT_STATUS_TONE[p.status] ?? "neutral"}>{p.status}</Chip>
                                                    </td>
                                                    <td className="px-5 py-2.5" style={{ color: c.textMuted }}>
                                                        {new Date(p.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="flex items-center justify-center py-10">
                                        <p className="text-sm" style={{ color: c.textMuted }}>No fee payments yet.</p>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

function isDarkTrack(colorScheme: string) {
    return colorScheme === "dark" ? "#1E293B" : "#F1F5F9";
}
