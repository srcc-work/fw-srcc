"use client";
import { useState } from "react";
import { ManagementTable } from "@/components/ManagementTable";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { Select, Tabs } from "@/components/ui/FormFields";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { useAdminData } from "@/hooks/useAdminApi";
import { dateRangeLabel, fmtDate, isoToday } from "@/lib/format";

const SCOPES = [{ value: "ALL", label: "All" }, { value: "YEARLY", label: "Yearly" }, { value: "MONTHLY", label: "Monthly" }, { value: "WEEKLY", label: "Weekly" }, { value: "DAILY", label: "Daily" }];
const STATUS: Record<string, [string, ChipTone]> = { PLANNED: ["Planned", "neutral"], IN_PROGRESS: ["In progress", "info"], DONE: ["Done", "success"], LATE: ["Overdue", "danger"] };
const statusOf = (p: any) => (p.status !== "DONE" && p.endDate < isoToday() ? "LATE" : p.status);

export default function TeachingPlansPage() {
    const [scope, setScope] = useState("ALL");
    const [teacher, setTeacher] = useState<string | null>(null);
    const { data, isLoading } = useAdminData("/admin/plans");
    const all: any[] = data?.plans ?? [];
    const teachers = [...new Map(all.map((p) => [p.teacherId, p.teacherName])).entries()].map(([value, label]) => ({ value, label }));
    const rows = all.filter((p) => (scope === "ALL" || p.scope === scope) && (!teacher || p.teacherId === teacher));
    const count = (s: string) => rows.filter((p) => statusOf(p) === s).length;
    return (
        <div className="mx-auto w-full max-w-[1200px] space-y-5 p-6">
            <Tabs value={scope} onChange={setScope} items={SCOPES} />
            <StatStrip><StatCard label="Plans" value={rows.length} /><StatCard label="Done" value={count("DONE")} /><StatCard label="In progress" value={count("IN_PROGRESS")} /><StatCard label="Overdue" value={count("LATE")} /></StatStrip>
            <ManagementTable rows={rows} isLoading={isLoading} getId={(p) => p.id} getSearchText={(p) => `${p.title} ${p.teacherName} ${p.batchName}`} searchPlaceholder="Search plans..." emptyMessage="Teachers have not added plans yet."
                toolbar={<Select className="w-[200px]" placeholder="All teachers" clearable data={teachers} value={teacher} onChange={setTeacher} />}
                columns={[
                    { key: "p", label: "Plan", render: (p) => <div className="max-w-[340px]"><p className="font-semibold">{p.title}</p>{p.details && <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{p.details}</p>}</div> },
                    { key: "t", label: "Teacher", render: (p) => p.teacherName },
                    { key: "b", label: "Batch", render: (p) => p.batchName },
                    { key: "d", label: "Dates", render: (p) => dateRangeLabel(p.startDate, p.endDate) },
                    { key: "s", label: "Status", render: (p) => { const [label, tone] = STATUS[statusOf(p)]; return <div><Chip tone={tone}>{label}</Chip>{p.completedAt && <p className="mt-1 text-xs text-[var(--text-muted)]">{fmtDate(p.completedAt)}{p.completionNote ? `: ${p.completionNote}` : ""}</p>}</div>; } },
                ]} />
        </div>
    );
}
