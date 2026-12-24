"use client";
// Identical in teach and admin: change both.
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { CheckCircle1, Pencil1, Plus, Trash1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { LIST, ListCard, ROW } from "@/components/ui/ListCard";
import { RecordForm } from "@/components/ui/RecordForm";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { PORTAL } from "@/hooks/usePortalToken";
import { fmtDate, isoToday } from "@/lib/format";
import { Page, Tabs } from "./Page";

interface Task { id: string; title: string; details: string | null; status: string; priority: string; dueOn: string | null; assigneeId: string; assigneeName: string; createdByName: string | null; canEdit: boolean }
type TaskList = { tasks: Task[]; late: number; statusCounts: Record<string, number>; people: { id: string; name: string; role: string }[] };
const ADMIN = PORTAL === "ADMIN";
const STATUSES = [{ value: "TODO", label: "To do" }, { value: "DOING", label: "Doing" }, { value: "DONE", label: "Done" }];

export function TaskBoard() {
    const [status, setStatus] = useState("");
    const [who, setWho] = useState("ALL");
    const [editing, setEditing] = useScreen<Task | "new" | null>("task", null, (id) => list.data?.tasks.find((x) => x.id === id));
    const list = usePagedList<TaskList>("/tasks", { status, mine: ADMIN && who === "MINE" ? "1" : null }, 15);
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const counts = list.data?.statusCounts ?? {}, today = isoToday();
    const move = async (t: Task, next: string) => { if (await run("PATCH", `/tasks/${t.id}/status`, { status: next }, next === "DONE" ? "Done. Well finished." : undefined)) list.mutate(); };
    const remove = async (t: Task) => { if (await confirm({ title: "Delete task", message: `Delete "${t.title}"?`, confirmLabel: "Delete" }) && (await run("DELETE", `/tasks/${t.id}`, undefined, "Task deleted."))) list.mutate(); };
    const old = editing === "new" ? null : editing;
    return (
        <Page>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs label="Status" value={status} onChange={setStatus} items={[{ value: "", label: "All", count: Object.values(counts).reduce((a, b) => a + b, 0) }, ...STATUSES.map((s) => ({ ...s, count: counts[s.value] ?? 0 }))]} />
                <Button leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>New task</Button>
            </div>
            {!!list.data?.late && <p className="text-sm font-semibold text-red-700 dark:text-red-400">{list.data.late} {list.data.late === 1 ? "task is" : "tasks are"} past the due date.</p>}
            <ListCard list={list} placeholder="Search tasks" filtered={!!status || who === "MINE"}
                filters={ADMIN && <Select data={[{ value: "ALL", label: "Everyone's tasks" }, { value: "MINE", label: "Only mine" }]} value={who} onChange={(v) => setWho(v ?? "ALL")} className="w-full sm:w-48" />}
                empty={<EmptyState icon={<CheckCircle1 />} pose="cheer" title="Nothing to do" description={ADMIN ? "Add a task for yourself, a colleague or a teacher. They are told about it at once." : "Tasks from the office appear here. You can add your own too."} action={<Button onClick={() => setEditing("new")}>New task</Button>} />}>
                <ul className={LIST}>
                    {list.data?.tasks.map((t) => {
                        const done = t.status === "DONE", late = !done && t.dueOn && t.dueOn < today;
                        return (
                            <li key={t.id} className={ROW}>
                                <button type="button" aria-label={done ? `Open ${t.title} again` : `Mark ${t.title} as done`} aria-pressed={done} onClick={() => move(t, done ? "TODO" : "DONE")}
                                    className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${done ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-transparent hover:border-emerald-600 dark:border-slate-600"}`}><CheckCircle1 size={16} /></button>
                                <div className="min-w-0 flex-1 basis-52">
                                    <p className={`break-words text-sm font-semibold ${done ? "text-slate-500 line-through" : "text-[#11224E] dark:text-white"}`}>{t.title}</p>
                                    {t.details && <p className="line-clamp-2 break-words text-sm text-slate-600 dark:text-slate-300">{t.details}</p>}
                                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{[ADMIN && t.assigneeName, !ADMIN && t.createdByName && `from ${t.createdByName}`, t.dueOn && `due ${fmtDate(t.dueOn)}`].filter(Boolean).join(", ")}</p>
                                </div>
                                <span className="flex items-center gap-2">
                                    {late && <Chip tone="danger">Late</Chip>}
                                    {t.priority === "HIGH" && !done && <Chip tone="warning">Important</Chip>}
                                    {!done && <Button size="xs" variant="outline" onClick={() => move(t, t.status === "TODO" ? "DOING" : "TODO")}>{t.status === "TODO" ? "Start" : "Pause"}</Button>}
                                    {t.canEdit && <><Button size="xs" variant="subtle" aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${t.title}`} onClick={() => remove(t)}><Trash1 size={15} /></Button></>}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </ListCard>
            {editing && (
                <RecordForm title={old ? "Edit task" : "New task"} saveLabel="Save task" initial={old ?? { priority: "NORMAL" }} onClose={() => setEditing(null)}
                    fields={[
                        { name: "title", label: "Task", required: true, maxLength: 160 },
                        ...(ADMIN ? [{ name: "assigneeId", label: "Who does it", type: "select" as const, required: true, options: (list.data?.people ?? []).map((p) => ({ value: p.id, label: `${p.name} (${p.role})` })) }] : []),
                        { name: "dueOn", label: "Due date (optional)", type: "date", half: true },
                        { name: "priority", label: "Priority", type: "select", required: true, half: true, options: [{ value: "HIGH", label: "Important" }, { value: "NORMAL", label: "Normal" }, { value: "LOW", label: "Can wait" }] },
                        { name: "details", label: "Details (optional)", type: "textarea", maxLength: 1500 },
                    ]}
                    onSave={async (v) => { const res = await run(old ? "PUT" : "POST", old ? `/tasks/${old.id}` : "/tasks", v, "Task saved."); if (res) list.mutate(); return !!res; }} />
            )}
        </Page>
    );
}
