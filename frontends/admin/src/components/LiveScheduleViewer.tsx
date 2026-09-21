"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarTime, ClockThree, User2, Eye, Video, CheckCircle1, FileTextMultiple, Layout5, Pencil1 } from "@tailgrids/icons";
import { Select, SegmentedControl, DateInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { resolveChartColor } from "@/lib/chartColors";
import { StatCard } from "@/components/ui/StatCard";
import { ClassDetailModal, canObserverJoin } from "@/components/ClassDetailModal";
import { EditClassModal } from "@/components/EditClassModal";
import { OperationsTimeline } from "@/components/OperationsTimeline";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface ScheduleClass {
    id: string;
    title: string;
    scheduledFor: string;
    duration: number;
    status: "PENDING" | "APPROVED" | "ACTIVE" | "COMPLETED";
    teacherId: string;
    teacherName: string | null;
    batchId: string | null;
    batchName: string | null;
    subject: string | null;
    grade: string | null;
    isEvaluation?: boolean;
}

const statusColors: Record<string, string> = {
    PENDING: "#64748B",
    APPROVED: colors.primary,
    ACTIVE: "#0ca678",
    COMPLETED: resolveChartColor("cyan.6"),
};

function Badge({ children, color, outline }: { children: React.ReactNode; color: string; outline?: boolean }) {
    return (
        <span
            className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5"
            style={outline ? { border: "1px solid #CBD5E1", color: "#64748B" } : { backgroundColor: color, color: "#FFFFFF" }}
        >
            {children}
        </span>
    );
}

// The live-classes/schedule viewer - originally the Schedule page's whole
// body, now shared so it can render directly on the Dashboard home page
// (below the stat tiles, so admin sees live classes without navigating
// away) as well as on its own /schedule route, which stays live only
// because classroom/[classId]'s observer-exit flow still routes back to
// it (`router.push("/schedule")`) - removing that route would break that
// back-navigation, so this only moves WHERE the primary experience lives,
// not the route itself.
export function LiveScheduleViewer() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const router = useRouter();

    const [teacherFilter, setTeacherFilter] = useState<string | null>(null);
    const [batchFilter, setBatchFilter] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [detailTarget, setDetailTarget] = useState<ScheduleClass | null>(null);
    const [editTarget, setEditTarget] = useState<ScheduleClass | null>(null);
    const [viewMode, setViewMode] = useState<"timeline" | "list">("timeline");
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());

    const query = new URLSearchParams();
    if (teacherFilter) query.set("teacherId", teacherFilter);
    if (batchFilter) query.set("batchId", batchFilter);
    if (statusFilter !== "ALL") query.set("status", statusFilter);

    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/schedule?${query.toString()}`, token] : null,
        swrFetcher,
    );
    const { data: teachersData } = useSWR(token ? ["/admin/teachers-directory", token] : null, swrFetcher);
    const { data: batchesData } = useSWR(token ? ["/admin/batches?approved=true&limit=100", token] : null, swrFetcher);

    const classes: ScheduleClass[] = data?.classes || [];
    const teacherOptions = useMemo(
        () => (teachersData?.teachers || []).map((t: any) => ({ value: t.id, label: `${t.fullName} [${shortId(t.id)}]` })),
        [teachersData],
    );
    const batchOptions = useMemo(
        () => (batchesData?.batches || []).map((b: any) => ({ value: b.id, label: b.name })),
        [batchesData],
    );

    const dayClasses = useMemo(
        () => classes.filter((c) => new Date(c.scheduledFor).toDateString() === selectedDate.toDateString()),
        [classes, selectedDate],
    );

    const stats = useMemo(() => {
        const live = dayClasses.filter((c) => c.status === "ACTIVE").length;
        const completed = dayClasses.filter((c) => c.status === "COMPLETED").length;
        const upcoming = dayClasses.filter((c) => c.status === "APPROVED" || c.status === "PENDING").length;
        return { live, completed, upcoming, total: dayClasses.length };
    }, [dayClasses]);

    function handleTimelineSelect(c: { id: string; title: string; status: string }) {
        // Timeline rows are the same ScheduleClass objects (just narrowed to
        // TimelineClass's shape by the component's prop type) - always open
        // the detail modal, never route straight into the classroom. Only
        // the modal's own Join button (gated by canObserverJoin, mirroring
        // the backend's adminObserveRoom check) can send the admin in.
        setDetailTarget(c as ScheduleClass);
    }

    return (
        <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <StatCard label="Classes today" value={stats.total} icon={<FileTextMultiple size={20} />} />
                <StatCard label="Live now" value={stats.live} hint="Join as observer" icon={<Video size={20} />} />
                <StatCard label="Scheduled" value={stats.upcoming} icon={<ClockThree size={20} />} />
                <StatCard label="Completed" value={stats.completed} hint="Reports available" icon={<CheckCircle1 size={20} />} />
            </div>

            <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
                <div className="flex items-center gap-3 flex-wrap">
                    <DateInput
                        value={selectedDate}
                        onChange={(v) => v && setSelectedDate(v)}
                        className="w-[190px]"
                    />
                    <Select
                        placeholder="Filter by teacher"
                        data={teacherOptions}
                        value={teacherFilter}
                        onChange={setTeacherFilter}
                        clearable
                        className="w-[200px]"
                    />
                    <Select
                        placeholder="Filter by batch"
                        data={batchOptions}
                        value={batchFilter}
                        onChange={setBatchFilter}
                        clearable
                        className="w-[200px]"
                    />
                    <Select
                        data={[
                            { value: "ALL", label: "All statuses" },
                            { value: "PENDING", label: "Pending" },
                            { value: "APPROVED", label: "Approved" },
                            { value: "ACTIVE", label: "Active" },
                            { value: "COMPLETED", label: "Completed" },
                        ]}
                        value={statusFilter}
                        onChange={(v) => setStatusFilter(v || "ALL")}
                        className="w-[170px]"
                    />
                </div>
                <SegmentedControl
                    value={viewMode}
                    onChange={(v) => setViewMode(v as "timeline" | "list")}
                    data={[
                        { value: "timeline", label: "Timeline" },
                        { value: "list", label: "List" },
                    ]}
                />
            </div>

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                </div>
            )}

            {!isLoading && classes.length === 0 && (
                <div className="rounded-2xl border p-8 text-center" style={{ borderColor: "var(--border)" }}>
                    <p className="text-sm text-slate-500">No classes match these filters.</p>
                </div>
            )}

            {!isLoading && classes.length > 0 && viewMode === "timeline" && (
                <OperationsTimeline classes={classes} date={selectedDate} onSelect={handleTimelineSelect} />
            )}

            {!isLoading && classes.length > 0 && viewMode === "list" && (
                <div className="space-y-3">
                    {classes.map((c) => (
                        <div
                            key={c.id}
                            onClick={() => setDetailTarget(c)}
                            className="bg-[var(--surface-card)] border border-[var(--border)] p-4 rounded-xl shadow-sm flex items-center justify-between flex-wrap gap-3 cursor-pointer hover:shadow-md transition-shadow"
                        >
                            <div>
                                <p className="font-semibold text-sm">{c.title}</p>
                                <div className="flex items-center gap-1.5 mt-1">
                                    {c.batchName && <Badge color="#F87B1B">{c.batchName}</Badge>}
                                    {c.subject && <Badge color="#64748B">{c.subject}</Badge>}
                                    {c.grade && <Badge color="#64748B" outline>{c.grade}</Badge>}
                                </div>
                            </div>
                            <div className="flex items-center gap-5">
                                <div className="flex items-center gap-1">
                                    <User2 size={14} className="text-[var(--text-muted)]" />
                                    <span className="text-xs text-slate-500">{c.teacherName || "Unknown"}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                    <ClockThree size={14} className="text-[var(--text-muted)]" />
                                    <span className="text-xs text-slate-500">
                                        {new Date(c.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {c.duration}min
                                    </span>
                                </div>
                                <Badge color={statusColors[c.status] || "#64748B"}>{c.status}</Badge>
                                <Tooltip label={c.status === "COMPLETED" || c.status === "ACTIVE" ? "Edit title/agenda (schedule is locked)" : "Edit class"}>
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); setEditTarget(c); }}
                                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                                        aria-label="Edit class"
                                    >
                                        <Pencil1 size={16} />
                                    </button>
                                </Tooltip>
                                {canObserverJoin(c) && (
                                    <Button
                                        size="xs"
                                        color={c.status === "ACTIVE" ? "teal" : "primary"}
                                        leftSection={<Eye size={14} />}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            router.push(`/classroom/${c.id}?title=${encodeURIComponent(c.title)}`);
                                        }}
                                    >
                                        Join as Observer
                                    </Button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <ClassDetailModal
                opened={!!detailTarget}
                onClose={() => setDetailTarget(null)}
                entry={detailTarget}
                token={token}
            />

            <EditClassModal
                opened={!!editTarget}
                onClose={() => setEditTarget(null)}
                token={token}
                entry={
                    editTarget
                        ? {
                              classId: editTarget.id,
                              title: editTarget.title,
                              status: editTarget.status,
                              scheduledFor: editTarget.scheduledFor,
                              duration: editTarget.duration,
                              teacherId: editTarget.teacherId,
                          }
                        : null
                }
                onSaved={() => mutate()}
            />
        </>
    );
}
