"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { CalendarTime, ChevronLeft, ChevronRight, Copy1, Plus } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Tabs, TextInput, Textarea } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useTeacherAction, useTeacherData } from "@/hooks/useTeacherApi";
import { dateRangeLabel, isoToday } from "@/lib/format";
import { useNotifications } from "@/lib/toast";
import { periodFor, periodLabel, shiftPeriod, type Scope } from "@/lib/planPeriod";
import { CopyPlansModal } from "./components/CopyPlansModal";

interface Plan { id: string; batchId: string; batchName: string; scope: Scope; title: string; details: string | null; startDate: string; endDate: string; status: "PLANNED" | "IN_PROGRESS" | "DONE"; completionNote: string | null }
const SCOPES = [{ value: "DAILY", label: "Day" }, { value: "WEEKLY", label: "Week" }, { value: "MONTHLY", label: "Month" }, { value: "YEARLY", label: "Year" }];
const STATUS: Record<Plan["status"], [string, ChipTone]> = { PLANNED: ["Planned", "neutral"], IN_PROGRESS: ["In progress", "info"], DONE: ["Done", "success"] };

function PlanModal({ plan, scope, day, onClose, onSaved }: { plan: Plan | null; scope: Scope; day: string; onClose: () => void; onSaved: () => void }) {
    const { data } = useTeacherData("/teacher/batches");
    const { run, busy } = useTeacherAction();
    const p = periodFor(scope, day);
    const [f, setF] = useState({ batchId: plan?.batchId ?? null as string | null, title: plan?.title ?? "", details: plan?.details ?? "", startDate: plan?.startDate ?? p.start, endDate: plan?.endDate ?? p.end });
    const batches = (data?.batches ?? []).map((b: any) => ({ value: b.id, label: b.name }));
    const save = async () => { if (await run(plan ? "PATCH" : "POST", plan ? `/teacher/plans/${plan.id}` : "/teacher/plans", plan ? f : { ...f, scope }, "Plan saved.")) { onSaved(); onClose(); } };
    return (
        <Modal opened onClose={onClose} title={plan ? "Edit plan" : "Add plan"} size="sm">
            <div className="flex flex-col gap-4">
                <Select label="Batch" required placeholder={batches.length ? "Choose a batch" : "No batches assigned to you yet"} data={batches} value={f.batchId} onChange={(batchId) => setF({ ...f, batchId })} disabled={!!plan} />
                <TextInput label="What will you cover?" required placeholder="Bank reconciliation statement" value={f.title} onChange={(title) => setF({ ...f, title })} />
                <Textarea label="Details" minRows={3} placeholder="Topics, examples, homework" value={f.details} onChange={(details) => setF({ ...f, details })} />
                <div className="grid grid-cols-2 gap-3"><TextInput label="From" type="date" value={f.startDate} onChange={(startDate) => setF({ ...f, startDate })} /><TextInput label="To" type="date" error={f.endDate && f.startDate && f.endDate < f.startDate ? "End date is before the start date." : undefined} value={f.endDate} onChange={(endDate) => setF({ ...f, endDate })} /></div>
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.batchId || !f.title.trim() || !f.startDate || !f.endDate || f.endDate < f.startDate} onClick={save}>Save plan</Button></div>
            </div>
        </Modal>
    );
}

export default function PlannerPage() {
    const [scope, setScope] = useState<Scope>("WEEKLY");
    const [day, setDay] = useState(isoToday);
    const { start, end } = periodFor(scope, day);
    const { data, isLoading, mutate } = useTeacherData<{ plans: Plan[] }>(`/teacher/plans?scope=${scope}&from=${start}&to=${end}`);
    const { run, busy } = useTeacherAction();
    const confirm = useConfirm();
    const [editing, setEditing] = useScreen<Plan | "new" | null>("plan", null, (id) => plans.find((x: Plan) => x.id === id));
    const [finishing, setFinishing] = useScreen<Plan | null>("finish-plan", null, (id) => plans.find((x: Plan) => x.id === id));
    const [copying, setCopying] = useScreen<boolean>("copy-plans", false);
    const toast = useNotifications();
    const copied = (n: number, skipped: number) => {
        toast.show({ color: "teal", message: `${n === 0 ? "Nothing new to copy." : `${n} ${n === 1 ? "plan" : "plans"} copied.`}${skipped ? ` ${skipped} already here.` : ""}` });
        mutate();
    };
    const [note, setNote] = useState("");
    const plans = data?.plans ?? [];
    const update = async (plan: Plan, body: object, msg: string) => { const ok = await run("PATCH", `/teacher/plans/${plan.id}`, body, msg); if (ok) mutate(); return ok; };
    return (
        <PageShell title="Teaching Plan" icon={<CalendarTime size={20} />} actions={<div className="flex flex-wrap gap-2"><Button variant="outline" leftSection={<Copy1 size={16} />} onClick={() => setCopying(true)}>Copy plans</Button><Button leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>Add plan</Button></div>}>
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Tabs value={scope} onChange={(v) => setScope(v as Scope)} items={SCOPES} />
                    <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="outline" color="gray" aria-label="Previous" onClick={() => setDay(shiftPeriod(scope, day, -1))}><ChevronLeft size={16} /></Button>
                        <p className="min-w-[160px] flex-1 sm:min-w-[190px] text-center text-sm font-semibold" aria-live="polite">{periodLabel(scope, day)}</p>
                        <Button size="sm" variant="outline" color="gray" aria-label="Next" onClick={() => setDay(shiftPeriod(scope, day, 1))}><ChevronRight size={16} /></Button>
                        <Button size="sm" variant="outline" onClick={() => setDay(isoToday())}>Today</Button>
                    </div>
                </div>
                {isLoading && !data ? <p className="py-16 text-center text-sm text-slate-500">Loading plans...</p> : plans.length === 0 ? (
                    <EmptyState icon={<CalendarTime size={26} />} title="Nothing planned here yet" description="Add what you will teach, then mark it done to keep your work log." action={<Button onClick={() => setEditing("new")}>Add plan</Button>} />
                ) : (<>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{plans.filter((p) => p.status === "DONE").length} of {plans.length} done</p>
                    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {plans.map((p) => {
                            const late = p.status !== "DONE" && p.endDate < isoToday();
                            return (
                                <li key={p.id} className="flex flex-wrap items-start gap-4 px-5 py-4">
                                    <div className="min-w-0 flex-1 basis-[280px]">
                                        <p className="font-semibold">{p.title}</p>
                                        <p className="text-sm text-slate-600 dark:text-slate-300">{p.batchName}, {dateRangeLabel(p.startDate, p.endDate)}</p>
                                        {p.details && <p className="mt-1.5 whitespace-pre-wrap text-sm">{p.details}</p>}
                                        {p.completionNote && <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">Work log: {p.completionNote}</p>}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Chip tone={late ? "danger" : STATUS[p.status][1]}>{late ? "Overdue" : STATUS[p.status][0]}</Chip>
                                        {p.status === "PLANNED" && <Button size="sm" variant="outline" disabled={busy} onClick={() => update(p, { status: "IN_PROGRESS" }, "Started.")}>Start</Button>}
                                        {p.status !== "DONE" ? <Button size="sm" disabled={busy} onClick={() => { setNote(""); setFinishing(p); }}>Mark done</Button> : <Button size="sm" variant="outline" color="gray" disabled={busy} onClick={() => update(p, { status: "IN_PROGRESS" }, "Reopened.")}>Reopen</Button>}
                                        <Button size="sm" variant="outline" color="gray" onClick={() => setEditing(p)}>Edit</Button>
                                        <Button size="sm" variant="outline" color="red" disabled={busy} onClick={async () => { if (await confirm({ title: "Delete plan", message: `Delete "${p.title}"?`, confirmLabel: "Delete plan" }) && await run("DELETE", `/teacher/plans/${p.id}`, undefined, "Plan deleted.")) mutate(); }}>Delete</Button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </>)}
            </div>
            {editing && <PlanModal plan={editing === "new" ? null : editing} scope={scope} day={day} onClose={() => setEditing(null)} onSaved={mutate} />}
            {copying && <CopyPlansModal scope={scope} day={day} onClose={() => setCopying(false)} onSaved={copied} />}
            {finishing && (
                <Modal opened onClose={() => setFinishing(null)} title="Mark as done" size="sm">
                    <div className="flex flex-col gap-4">
                        <p className="text-sm font-medium">{finishing.title}</p>
                        <Textarea label="Work log (optional)" placeholder="What was covered, what is left over" value={note} onChange={setNote} />
                        <div className="screen-actions"><Button loading={busy} onClick={async () => { if (await update(finishing, { status: "DONE", completionNote: note }, "Marked as done.")) setFinishing(null); }}>Mark done</Button></div>
                    </div>
                </Modal>
            )}
        </PageShell>
    );
}
