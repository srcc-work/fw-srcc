"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { FileTextMultiple, UserMultiple4, CheckCircle1, XmarkCircle } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { FilterPills } from "@/components/ui/FilterPills";
import { Chip, ATTENDANCE_STATUS_TONE } from "@/components/ui/Chip";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface RollCallSession {
    classId: string;
    title: string;
    scheduledFor: string;
    teacherName: string | null;
    batchName: string | null;
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendanceRate: number;
}

function RateBar({ rate }: { rate: number }) {
    return (
        <div className="flex items-center gap-2 min-w-[110px]">
            <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-[#11224E]" style={{ width: `${rate}%` }} />
            </div>
            <span className="text-xs font-semibold" style={{ color: colors.textPrimary }}>{rate}%</span>
        </div>
    );
}

export default function AdminAttendancePage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";

    const { data, isLoading } = useSWR(
        token ? ["/admin/roll-call", token] : null,
        swrFetcher,
    );

    const sessions: RollCallSession[] = data?.sessions || [];
    const [batchFilter, setBatchFilter] = useState<string>("all");

    const batchNames = useMemo(
        () => Array.from(new Set(sessions.map((s) => s.batchName).filter(Boolean))) as string[],
        [sessions],
    );

    const filtered = useMemo(
        () => (batchFilter === "all" ? sessions : sessions.filter((s) => s.batchName === batchFilter)),
        [sessions, batchFilter],
    );

    const stats = useMemo(() => {
        const totalStudentMarks = sessions.reduce((s, sess) => s + sess.total, 0);
        const totalPresent = sessions.reduce((s, sess) => s + sess.present + sess.late, 0);
        const avgRate = sessions.length > 0 ? Math.round(sessions.reduce((s, sess) => s + sess.attendanceRate, 0) / sessions.length) : 0;
        const totalAbsent = sessions.reduce((s, sess) => s + sess.absent, 0);
        return { sessionCount: sessions.length, totalStudentMarks, totalPresent, avgRate, totalAbsent };
    }, [sessions]);

    const columns: ManagementTableColumn<RollCallSession>[] = [
        {
            key: "class",
            label: "Class",
            render: (s) => (
                <div>
                    <p className="text-sm font-semibold truncate">{s.title}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{s.batchName ?? "-"} · {s.teacherName ?? "-"}</p>
                </div>
            ),
        },
        {
            key: "scheduledFor",
            label: "Date",
            render: (s) => new Date(s.scheduledFor).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        },
        {
            key: "breakdown",
            label: "Breakdown",
            render: (s) => (
                <div className="flex items-center gap-1.5 flex-wrap">
                    <Chip tone={ATTENDANCE_STATUS_TONE.PRESENT}>{s.present}</Chip>
                    <Chip tone={ATTENDANCE_STATUS_TONE.LATE}>{s.late}</Chip>
                    <Chip tone={ATTENDANCE_STATUS_TONE.EXCUSED}>{s.excused}</Chip>
                    <Chip tone={ATTENDANCE_STATUS_TONE.ABSENT}>{s.absent}</Chip>
                </div>
            ),
        },
        {
            key: "total",
            label: "Marked",
            render: (s) => <span className="text-sm">{s.total}</span>,
        },
        {
            key: "rate",
            label: "Attendance Rate",
            render: (s) => <RateBar rate={s.attendanceRate} />,
        },
    ];

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                {isLoading ? (
                    <div className="flex justify-center items-center min-h-[300px]">
                        <div className="w-7 h-7 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#11224E] dark:border-t-slate-300 animate-spin" />
                    </div>
                ) : (
                    <div className="flex flex-col gap-5">
                        <StatStrip>
                            <StatCard label="Sessions Recorded" value={stats.sessionCount} hint="Last 50 roll-calls" icon={<FileTextMultiple size={20} />} delay={0.05} />
                            <StatCard label="Average Attendance" value={`${stats.avgRate}%`} hint="Across recorded sessions" icon={<UserMultiple4 size={20} />} delay={0.1} />
                            <StatCard label="Present + Late Marks" value={stats.totalPresent} hint="Total student marks" icon={<CheckCircle1 size={20} />} delay={0.15} />
                            <StatCard label="Absent Marks" value={stats.totalAbsent} hint="Total student marks" icon={<XmarkCircle size={20} />} delay={0.2} />
                        </StatStrip>

                        <ManagementTable
                            rows={filtered}
                            columns={columns}
                            getId={(s) => s.classId}
                            getSearchText={(s) => `${s.title} ${s.batchName ?? ""} ${s.teacherName ?? ""}`}
                            searchPlaceholder="Search by class, batch, or teacher..."
                            emptyMessage="No roll-call sessions recorded yet."
                            toolbar={
                                batchNames.length > 0 ? (
                                    <FilterPills
                                        value={batchFilter}
                                        onChange={setBatchFilter}
                                        options={[{ value: "all", label: "All batches" }, ...batchNames.map((b) => ({ value: b, label: b }))]}
                                    />
                                ) : undefined
                            }
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
