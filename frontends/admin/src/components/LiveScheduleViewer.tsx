"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, Pencil1 } from "@tailgrids/icons";
import { Select, SegmentedControl, DateInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { colors } from "@/theme/tokens";
import { ClassDetailModal, canObserverJoin } from "@/components/ClassDetailModal";
import { EditClassModal } from "@/components/EditClassModal";
import { ClassCalendar, type CalendarEvent } from "@/components/ClassCalendar";
import { useCalendarDates } from "@/hooks/useCalendarDates";
import { classPlace } from "@/lib/format";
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
    mode?: "ONLINE" | "OFFLINE";
    roomName?: string | null;
}

const statusColors: Record<string, string> = {
    PENDING: colors.primary,
    APPROVED: colors.primary,
    ACTIVE: "#DC2626",
    COMPLETED: "#64748B",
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
    const dates = useCalendarDates();
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const router = useRouter();

    const [teacherFilter, setTeacherFilter] = useState<string | null>(null);
    const [batchFilter, setBatchFilter] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<string>("ALL");
    const [detailTarget, setDetailTarget] = useScreen<ScheduleClass | null>("class", null, (id) => classes.find((x) => x.id === id));
    const [editTarget, setEditTarget] = useScreen<ScheduleClass | null>("edit-class", null, (id) => classes.find((x) => x.id === id));
    const [viewMode, setViewMode] = useState<"timeline" | "list" | "calendar">("timeline");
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

    const events: CalendarEvent[] = useMemo(() => classes.map((c) => ({
        id: c.id, title: c.batchName || c.title, detail: [classPlace(c), c.teacherName].filter(Boolean).join(", "), start: new Date(c.scheduledFor), minutes: c.duration || 60,
        tone: c.status === "COMPLETED" ? "done" : c.status === "ACTIVE" ? "live" : new Date(c.scheduledFor).getTime() + (c.duration || 60) * 60_000 < Date.now() ? "missed" : "upcoming",
    })), [classes]);

    const stats = useMemo(() => {
        const live = dayClasses.filter((c) => c.status === "ACTIVE").length;
        const completed = dayClasses.filter((c) => c.status === "COMPLETED").length;
        const upcoming = dayClasses.filter((c) => c.status === "APPROVED" || c.status === "PENDING").length;
        return { live, completed, upcoming, total: dayClasses.length };
    }, [dayClasses]);

    const groupedByDay = useMemo(() => {
        const sorted = [...classes].sort((a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime());
        const groups: { key: string; label: string; items: ScheduleClass[] }[] = [];
        for (const c of sorted) {
            const d = new Date(c.scheduledFor);
            const key = d.toDateString();
            let g = groups[groups.length - 1];
            if (!g || g.key !== key) {
                g = { key, label: d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" }), items: [] };
                groups.push(g);
            }
            g.items.push(c);
        }
        return groups;
    }, [classes]);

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
            <div className="mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                    <p className="text-sm text-slate-500">
                        <span className="font-semibold text-[#11224E] dark:text-white">
                            {selectedDate.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
                        </span>
                        {" · "}
                        {stats.total} {stats.total === 1 ? "class" : "classes"}
                        {" · "}
                        <span className={stats.live > 0 ? "font-semibold text-red-600" : ""}>{stats.live} live</span>
                        {" · "}
                        {stats.upcoming} scheduled
                        {" · "}
                        {stats.completed} completed
                    </p>
                    <SegmentedControl
                        value={viewMode}
                        onChange={(v) => setViewMode(v as "timeline" | "list" | "calendar")}
                        data={[
                            { value: "timeline", label: "Day plan" },
                            { value: "calendar", label: "Calendar" },
                            { value: "list", label: "List" },
                        ]}
                    />
                </div>
                <div className="grid gap-3 px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
                    {viewMode === "timeline" && <DateInput value={selectedDate} onChange={(v) => v && setSelectedDate(v)} />}
                    <Select
                        placeholder="Filter by teacher"
                        data={teacherOptions}
                        value={teacherFilter}
                        onChange={setTeacherFilter}
                        clearable
                    />
                    <Select
                        placeholder="Filter by batch"
                        data={batchOptions}
                        value={batchFilter}
                        onChange={setBatchFilter}
                        clearable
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
                    />
                </div>
            </div>

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            )}

            {!isLoading && classes.length === 0 && viewMode !== "calendar" && (
                <div className="rounded-2xl border p-8 text-center" style={{ borderColor: "var(--border)" }}>
                    <p className="text-sm text-slate-500">No classes match these filters.</p>
                </div>
            )}

            {!isLoading && classes.length > 0 && viewMode === "timeline" && (
                <OperationsTimeline classes={classes} date={selectedDate} onSelect={handleTimelineSelect} />
            )}

            {!isLoading && viewMode === "calendar" && (
                <ClassCalendar dates={dates} events={events} now={new Date()} onSelect={(id) => setDetailTarget(classes.find((c) => c.id === id) ?? null)} />
            )}

            {!isLoading && classes.length > 0 && viewMode === "list" && (
                <div className="flex flex-col gap-5">
                    {groupedByDay.map((group) => (
                        <section key={group.key}>
                            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                                {group.label}
                                <span className="ml-2 font-medium normal-case tracking-normal">
                                    {group.items.length} {group.items.length === 1 ? "class" : "classes"}
                                </span>
                            </h3>
                            <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/40">
                                {group.items.map((c) => (
                                    <li key={c.id}>
                                        <div
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => setDetailTarget(c)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    setDetailTarget(c);
                                                }
                                            }}
                                            className="grid cursor-pointer grid-cols-[72px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[84px_minmax(0,1fr)_auto] transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                        >
                                            <span className="text-sm font-semibold tabular-nums text-[#11224E] dark:text-white">
                                                {new Date(c.scheduledFor).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                                <span className="block text-xs font-normal text-slate-500">{c.duration} min</span>
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-semibold">{c.title}</span>
                                                <span className="block truncate text-xs text-slate-500">
                                                    {[c.batchName, c.subject, c.grade].filter(Boolean).join(" · ") || "No batch"}
                                                    {" · "}
                                                    {c.teacherName || "Unknown teacher"}
                                                </span>
                                            </span>
                                            <span className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1">
                                                <Badge color={statusColors[c.status] || "#64748B"}>{c.status}</Badge>
                                                <Tooltip label={c.status === "COMPLETED" || c.status === "ACTIVE" ? "Edit title/agenda (schedule is locked)" : "Edit class"}>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); setEditTarget(c); }}
                                                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                                            </span>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </section>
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
