import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

export interface BatchPerformanceRow {
    batchName: string;
    examCount: number;
    submissionCount: number;
    avgScorePercent: number | null;
    sessionCount: number;
    avgAttendanceRate: number | null;
}

function RateBar({ rate }: { rate: number | null }) {
    if (rate === null) {
        return <span className="text-xs" style={{ color: "#94A3B8" }}>No data</span>;
    }
    const tone = rate >= 70 ? colors.success : rate >= 40 ? colors.warning : colors.danger;
    return (
        <div className="flex items-center gap-2 min-w-[110px]">
            <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${rate}%`, backgroundColor: tone }} />
            </div>
            <span className="text-xs font-semibold" style={{ color: colors.textPrimary }}>{rate}%</span>
        </div>
    );
}

export function BatchPerformanceTable({ rows }: { rows: BatchPerformanceRow[] }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const columns: ManagementTableColumn<BatchPerformanceRow>[] = [
        {
            key: "batchName",
            label: "Batch",
            render: (r) => <span className="text-sm font-semibold">{r.batchName}</span>,
        },
        {
            key: "exams",
            label: "Exams",
            render: (r) => (
                <div>
                    <p className="text-sm">{r.examCount}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{r.submissionCount} submissions</p>
                </div>
            ),
        },
        {
            key: "avgScore",
            label: "Avg Score",
            render: (r) => <RateBar rate={r.avgScorePercent} />,
        },
        {
            key: "sessions",
            label: "Roll-Call Sessions",
            render: (r) => <span className="text-sm">{r.sessionCount}</span>,
        },
        {
            key: "attendance",
            label: "Avg Attendance",
            render: (r) => <RateBar rate={r.avgAttendanceRate} />,
        },
    ];

    return (
        <ManagementTable
            rows={rows}
            columns={columns}
            getId={(r) => r.batchName}
            getSearchText={(r) => r.batchName}
            searchPlaceholder="Search by batch..."
            emptyMessage="No exam or attendance data recorded yet."
        />
    );
}
