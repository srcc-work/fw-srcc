"use client";
import { useScreen } from "@/hooks/useScreen";
import { useMemo, useState } from "react";
import { CalendarTime } from "@tailgrids/icons";
import { ManagementTable } from "@/components/ManagementTable";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl, Select, Tabs, TextInput, Textarea } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { dateRangeLabel, fmtDateTime, isoToday } from "@/lib/format";

interface LeaveClass { id: string; title: string; scheduledFor: string; duration: number }
interface Leave { id: string; teacherName: string; startDate: string; endDate: string; reason: string; status: string; isPaid: boolean; reviewNote: string | null; classes: LeaveClass[] }

const TONE: Record<string, ChipTone> = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "neutral" };
const LABEL: Record<string, string> = { PENDING: "Waiting", APPROVED: "Approved", REJECTED: "Not approved", CANCELLED: "Cancelled" };

function ReviewModal({ leave, onClose, onDone }: { leave: Leave; onClose: () => void; onDone: () => void }) {
    const { run, busy } = useAdminAction();
    const [pay, setPay] = useState("paid");
    const [reviewNote, setNote] = useState("");
    const decide = async (decision: "APPROVED" | "REJECTED") => {
        if (await run("POST", `/admin/leaves/${leave.id}/review`, { decision, isPaid: pay === "paid", reviewNote }, decision === "APPROVED" ? "Leave approved." : "Teacher informed.")) { onDone(); onClose(); }
    };
    return (
        <Modal opened onClose={onClose} title={`Leave request from ${leave.teacherName}`} size="sm">
            <div className="flex flex-col gap-4">
                <div className="text-sm"><p className="font-semibold">{dateRangeLabel(leave.startDate, leave.endDate)}</p><p className="mt-1 text-[var(--text-muted)]">{leave.reason}</p></div>
                <p className="text-sm">{leave.classes.length ? `${leave.classes.length} classes need cover. You can arrange them after approving.` : "No classes are scheduled on these dates."}</p>
                <SegmentedControl fullWidth value={pay} onChange={setPay} data={[{ value: "paid", label: "Paid leave" }, { value: "unpaid", label: "Unpaid leave" }]} />
                {pay === "unpaid" && <p className="text-xs text-[var(--text-muted)]">For salaried teachers, these days are deducted in that month&apos;s payroll.</p>}
                <Textarea label="Note to teacher (optional)" minRows={2} value={reviewNote} onChange={setNote} />
                <div className="screen-actions"><Button variant="outline" color="red" disabled={!!busy} onClick={() => decide("REJECTED")}>Do not approve</Button><Button loading={!!busy} onClick={() => decide("APPROVED")}>Approve</Button></div>
            </div>
        </Modal>
    );
}

function ArrangeModal({ cls, leaveId, onClose, onDone }: { cls: LeaveClass; leaveId?: string; onClose: () => void; onDone: () => void }) {
    const { data } = useAdminData(`/admin/classes/${cls.id}/substitutes`);
    const { run, busy } = useAdminAction();
    const [mode, setMode] = useState("substitute");
    const [teacherId, setTeacher] = useState<string | null>(null);
    const [date, setDate] = useState("");
    const [startTime, setTime] = useState("");
    const teachers: any[] = data?.teachers ?? [];
    const free = teachers.filter((t) => !t.busy);
    const save = async () => {
        const res = await run("POST", `/admin/classes/${cls.id}/adjust`, mode === "substitute" ? { teacherId, leaveId } : { date, startTime, leaveId });
        if (res) { onDone(); onClose(); }
    };
    return (
        <Modal opened onClose={onClose} title={cls.title} size="sm">
            <div className="flex flex-col gap-4">
                <p className="text-sm text-[var(--text-muted)]">{fmtDateTime(cls.scheduledFor)}, {cls.duration} minutes</p>
                <SegmentedControl fullWidth value={mode} onChange={setMode} data={[{ value: "substitute", label: "Another teacher" }, { value: "makeup", label: "Another time" }]} />
                {mode === "substitute" ? (
                    <Select label="Teacher" placeholder={data ? (free.length ? "Choose a teacher" : "No teacher is free then") : "Checking who is free..."} description={teachers.length > free.length ? `${teachers.length - free.length} teachers are busy or on leave at this time.` : undefined}
                        data={free.map((t) => ({ value: t.id, label: t.fullName }))} value={teacherId} onChange={setTeacher} />
                ) : (
                    <div className="grid grid-cols-2 gap-3"><TextInput label="New date" type="date" value={date} onChange={setDate} /><TextInput label="Start time" type="time" value={startTime} onChange={setTime} /></div>
                )}
                <p className="text-xs text-[var(--text-muted)]">Students and teachers are told about the change straight away.</p>
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button loading={!!busy} disabled={mode === "substitute" ? !teacherId : !date || !startTime} onClick={save}>Save change</Button></div>
            </div>
        </Modal>
    );
}

export default function LeavesPage() {
    const { data, isLoading, mutate } = useAdminData("/admin/leaves");
    const { data: adj, mutate: mutateAdj } = useAdminData("/admin/class-adjustments");
    const leaves: Leave[] = useMemo(() => data?.leaves ?? [], [data]);
    const [tab, setTab] = useState("requests");
    const [reviewing, setReviewing] = useScreen<Leave | null>("leave", null, (id) => leaves.find((x) => x.id === id));
    const [arranging, setArranging] = useState<{ cls: LeaveClass; leaveId: string } | null>(null);
    const uncovered = leaves.filter((l) => l.status === "APPROVED" && l.endDate >= isoToday() && l.classes.length > 0);
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            <Tabs value={tab} onChange={setTab} items={[{ value: "requests", label: "Leave requests" }, { value: "cover", label: `Classes to cover (${uncovered.reduce((n, l) => n + l.classes.length, 0)})` }, { value: "changes", label: "Changes made" }]} />
            {tab === "requests" && (
                <ManagementTable rows={leaves} isLoading={isLoading} getId={(l) => l.id} getSearchText={(l) => `${l.teacherName} ${l.reason}`} searchPlaceholder="Search teachers..." emptyMessage="No leave requests yet."
                    columns={[
                        { key: "t", label: "Teacher", render: (l) => <span className="font-semibold">{l.teacherName}</span> },
                        { key: "d", label: "Dates", render: (l) => dateRangeLabel(l.startDate, l.endDate) },
                        { key: "r", label: "Reason", render: (l) => <span className="line-clamp-2 max-w-[280px]">{l.reason}</span> },
                        { key: "s", label: "Status", render: (l) => <div className="flex items-center gap-2"><Chip tone={TONE[l.status]}>{LABEL[l.status]}</Chip>{l.status === "APPROVED" && <span className="text-xs text-[var(--text-muted)]">{l.isPaid ? "Paid" : "Unpaid"}</span>}</div> },
                        { key: "a", label: "", render: (l) => l.status === "PENDING" ? <div className="flex justify-end"><Button size="sm" onClick={() => setReviewing(l)}>Review</Button></div> : null },
                    ]} />
            )}
            {tab === "cover" && (uncovered.length === 0 ? <EmptyState icon={<CalendarTime size={26} />} title="Every class is covered" description="Classes that fall during approved leave appear here." /> : uncovered.map((l) => (
                <section key={l.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface-card)]">
                    <h2 className="border-b border-[var(--border)] px-5 py-3 text-sm font-semibold">{l.teacherName}, {dateRangeLabel(l.startDate, l.endDate)}</h2>
                    <ul className="divide-y divide-[var(--border)]">
                        {l.classes.map((cls) => (
                            <li key={cls.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                                <div><p className="text-sm font-medium">{cls.title}</p><p className="text-xs text-[var(--text-muted)]">{fmtDateTime(cls.scheduledFor)}</p></div>
                                <Button size="sm" onClick={() => setArranging({ cls, leaveId: l.id })}>Arrange</Button>
                            </li>
                        ))}
                    </ul>
                </section>
            )))}
            {tab === "changes" && (
                <ManagementTable rows={(adj?.adjustments ?? []) as any[]} getId={(a) => a.id} getSearchText={(a) => `${a.title} ${a.originalTeacher} ${a.substituteTeacher}`} emptyMessage="No classes have been changed."
                    columns={[
                        { key: "c", label: "Class", render: (a) => <span className="font-medium">{a.title}</span> },
                        { key: "k", label: "Change", render: (a) => a.kind === "SUBSTITUTE" ? `${a.originalTeacher ?? "-"} to ${a.substituteTeacher ?? "-"}` : `Moved from ${fmtDateTime(a.previousStart)}` },
                        { key: "w", label: "Class time", render: (a) => fmtDateTime(a.newStart) },
                    ]} />
            )}
            {reviewing && <ReviewModal leave={reviewing} onClose={() => setReviewing(null)} onDone={mutate} />}
            {arranging && <ArrangeModal cls={arranging.cls} leaveId={arranging.leaveId} onClose={() => setArranging(null)} onDone={() => { mutate(); mutateAdj(); }} />}
        </div>
    );
}
