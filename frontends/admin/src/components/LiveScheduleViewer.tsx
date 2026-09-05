"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
    IconCalendarTime,
    IconClock,
    IconUser,
    IconEye,
    IconVideo,
    IconCircleCheck,
    IconListDetails,
    IconLayoutList,
    IconTimeline,
    IconPencil,
} from "@tabler/icons-react";
import {
    Select,
    Badge,
    Loader,
    Text,
    Group,
    Paper,
    Button,
    SimpleGrid,
    SegmentedControl,
    ActionIcon,
    Tooltip,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { radii } from "@/theme/tokens";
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
    PENDING: "gray",
    APPROVED: "ocean",
    ACTIVE: "teal",
    COMPLETED: "cyan",
};

// The live-classes/schedule viewer — originally the Schedule page's whole
// body, now shared so it can render directly on the Dashboard home page
// (below the stat tiles, so admin sees live classes without navigating
// away) as well as on its own /schedule route, which stays live only
// because classroom/[classId]'s observer-exit flow still routes back to
// it (`router.push("/schedule")`) — removing that route would break that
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
        // TimelineClass's shape by the component's prop type) — always open
        // the detail modal, never route straight into the classroom. Only
        // the modal's own Join button (gated by canObserverJoin, mirroring
        // the backend's adminObserveRoom check) can send the admin in.
        setDetailTarget(c as ScheduleClass);
    }

    return (
        <>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} mb="lg">
                <StatCard label="Classes today" value={stats.total} icon={<IconListDetails size={20} />} />
                <StatCard label="Live now" value={stats.live} hint="Join as observer" icon={<IconVideo size={20} />} />
                <StatCard label="Scheduled" value={stats.upcoming} icon={<IconClock size={20} />} />
                <StatCard label="Completed" value={stats.completed} hint="Reports available" icon={<IconCircleCheck size={20} />} />
            </SimpleGrid>

            <Group mb="lg" gap="md" wrap="wrap" justify="space-between">
                <Group gap="md" wrap="wrap">
                    <DatePickerInput
                        value={selectedDate as any}
                        onChange={(v) => v && setSelectedDate(new Date(v as any))}
                        valueFormat="ddd, MMM D YYYY"
                        leftSection={<IconCalendarTime size={16} />}
                        w={190}
                        clearable={false}
                    />
                    <Select
                        placeholder="Filter by teacher"
                        data={teacherOptions}
                        value={teacherFilter}
                        onChange={setTeacherFilter}
                        searchable
                        clearable
                        w={200}
                    />
                    <Select
                        placeholder="Filter by batch"
                        data={batchOptions}
                        value={batchFilter}
                        onChange={setBatchFilter}
                        searchable
                        clearable
                        w={200}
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
                        w={170}
                    />
                </Group>
                <SegmentedControl
                    value={viewMode}
                    onChange={(v) => setViewMode(v as "timeline" | "list")}
                    data={[
                        { value: "timeline", label: (<Group gap={6} wrap="nowrap"><IconTimeline size={14} /><span>Timeline</span></Group>) as any },
                        { value: "list", label: (<Group gap={6} wrap="nowrap"><IconLayoutList size={14} /><span>List</span></Group>) as any },
                    ]}
                />
            </Group>

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>
            )}

            {!isLoading && classes.length === 0 && (
                <Paper withBorder p="xl" radius={radii.lg} style={{ borderColor: "var(--border)", textAlign: "center" }}>
                    <Text size="sm" c="dimmed">No classes match these filters.</Text>
                </Paper>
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
                                <Text fw={600} size="sm">{c.title}</Text>
                                <Group gap={6} mt={4}>
                                    {c.batchName && <Badge size="sm" variant="light" color="cyan">{c.batchName}</Badge>}
                                    {c.subject && <Badge size="sm" variant="light">{c.subject}</Badge>}
                                    {c.grade && <Badge size="sm" variant="outline" color="gray">{c.grade}</Badge>}
                                </Group>
                            </div>
                            <Group gap="lg">
                                <Group gap={4}>
                                    <IconUser size={14} className="text-[var(--text-muted)]" />
                                    <Text size="xs" c="dimmed">{c.teacherName || "Unknown"}</Text>
                                </Group>
                                <Group gap={4}>
                                    <IconClock size={14} className="text-[var(--text-muted)]" />
                                    <Text size="xs" c="dimmed">
                                        {new Date(c.scheduledFor).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {c.duration}min
                                    </Text>
                                </Group>
                                <Badge size="sm" color={statusColors[c.status] || "gray"} variant="light">{c.status}</Badge>
                                <Tooltip label={c.status === "COMPLETED" || c.status === "ACTIVE" ? "Edit title/agenda (schedule is locked)" : "Edit class"}>
                                    <ActionIcon
                                        variant="light"
                                        color="gray"
                                        onClick={(e) => { e.stopPropagation(); setEditTarget(c); }}
                                        aria-label="Edit class"
                                    >
                                        <IconPencil size={16} />
                                    </ActionIcon>
                                </Tooltip>
                                {canObserverJoin(c) && (
                                    <Button
                                        size="xs"
                                        color={c.status === "ACTIVE" ? "teal" : "ocean"}
                                        leftSection={<IconEye size={14} />}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            router.push(`/classroom/${c.id}?title=${encodeURIComponent(c.title)}`);
                                        }}
                                    >
                                        Join as Observer
                                    </Button>
                                )}
                            </Group>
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
