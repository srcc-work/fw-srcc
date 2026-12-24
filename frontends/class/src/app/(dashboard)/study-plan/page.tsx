"use client";
import { useEffect, useRef, useState } from "react";
import { CheckCircle1, Pencil1, Play, Plus, Reload, Trash1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { Panel } from "@/components/ui/Panel";
import { RecordForm } from "@/components/ui/RecordForm";
import { Page, Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { useScreen } from "@/hooks/useScreen";
import { addDays, fmtDate, isoToday } from "@/lib/format";
import { useNotifications } from "@/lib/toast";
import { FocusTimer } from "./components/FocusTimer";
import { claimTimer, minutesDone, readTimer, writeTimer, type Timer } from "./components/timer";

interface StudyTask { id: string; title: string; subject: string | null; studyOn: string; targetMinutes: number; spentMinutes: number; doneAt: string | null }
interface Plan { tasks: StudyTask[]; counts: Record<string, number>; week: { day: string; minutes: number }[] }
const time = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

export default function StudyPlanPage() {
    const [show, setShow] = useState("TODAY");
    const list = usePagedList<Plan>("/student/study-tasks", { show }, 15);
    const [editing, setEditing] = useScreen<StudyTask | "new" | null>("study", null, (id) => list.data?.tasks.find((t) => t.id === id));
    const [timer, setTimer] = useState<Timer | null>(null);
    const { run } = usePortalAction();
    const toast = useNotifications();
    const confirm = useConfirm();
    const saving = useRef(false);
    useEffect(() => { setTimer(readTimer()); const onChange = (e: StorageEvent) => { if (e.key === null || e.key.startsWith("study-timer")) setTimer(readTimer()); }; window.addEventListener("storage", onChange); return () => window.removeEventListener("storage", onChange); }, []);

    const change = (t: Timer | null) => { writeTimer(t); setTimer(t); };
    /** Saves the minutes once, even with the page open in two tabs. */
    const finish = async () => {
        if (saving.current) return;
        saving.current = true;
        try {
            const t = claimTimer();
            setTimer(null);
            if (!t) return;
            const minutes = minutesDone(t);
            if (minutes < 1) { toast.show({ color: "blue", message: "Less than a minute, so nothing was added." }); return; }
            if (await run("POST", `/student/study-tasks/${t.taskId}/time`, { minutes }, `${time(minutes)} added to ${t.title}.`)) list.mutate();
            else change({ ...t, ranMs: minutes * 60_000, since: null }); // kept, so it can be saved again
        } finally { saving.current = false; }
    };
    const start = async (t: StudyTask) => {
        if (timer) { toast.show({ color: "blue", message: `Finish the timer for ${timer.title} first.` }); return; }
        change({ taskId: t.id, title: t.title, length: Math.min(25, Math.max(5, t.targetMinutes - t.spentMinutes)), ranMs: 0, since: Date.now() });
    };
    const mark = async (t: StudyTask) => { if (await run("PATCH", `/student/study-tasks/${t.id}/done`, { done: !t.doneAt }, t.doneAt ? "Back on your list." : "Well done.")) list.mutate(); };
    const remove = async (t: StudyTask) => { if (await confirm({ title: "Delete from plan", message: `Delete "${t.title}"?${t.spentMinutes ? " The time you studied goes with it." : ""}`, confirmLabel: "Delete" }) && (await run("DELETE", `/student/study-tasks/${t.id}`, undefined, "Deleted."))) { if (timer?.taskId === t.id) change(null); list.mutate(); } };

    const old = editing === "new" ? null : editing, today = isoToday(), week = list.data?.week ?? [], most = Math.max(60, ...week.map((d) => d.minutes)), total = week.reduce((n, d) => n + d.minutes, 0), c = list.data?.counts ?? {};
    return (
        <Page>
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="min-w-0">
                    <ListCard list={list}
                        filters={<><Tabs label="Show" value={show} onChange={setShow} items={[{ value: "TODAY", label: "Today", count: c.TODAY }, { value: "UPCOMING", label: "Later", count: c.UPCOMING }, { value: "DONE", label: "Done", count: c.DONE }]} /><Button className="sm:ml-auto" leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>Add to plan</Button></>}
                        empty={<EmptyState pose={show === "DONE" ? "read" : "cheer"} title={show === "TODAY" ? "Nothing planned for today" : show === "DONE" ? "Nothing finished yet" : "Nothing planned for later"} description="Write down one chapter or exercise, and how long you want to spend on it." action={show !== "DONE" ? <Button onClick={() => setEditing("new")}>Add to plan</Button> : undefined} />}>
                        <ul className={LIST}>
                            {list.data?.tasks.map((t) => (
                                <li key={t.id} className={ROW}>
                                    <button type="button" onClick={() => mark(t)} aria-label={t.doneAt ? `Put ${t.title} back` : `Mark ${t.title} as done`} className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 ${t.doneAt ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 text-transparent hover:border-[#11224E] hover:text-[#11224E] dark:border-slate-600 dark:hover:border-white dark:hover:text-white"}`}>{t.doneAt ? <Reload size={14} /> : <CheckCircle1 size={16} />}</button>
                                    <div className="min-w-0 flex-1 basis-48">
                                        <p className={`break-words font-semibold ${t.doneAt ? "text-slate-500 dark:text-slate-400" : "text-[#11224E] dark:text-white"}`}>{t.title}</p>
                                        <p className={MUTED}>{[t.subject, t.studyOn === today ? "today" : fmtDate(t.studyOn)].filter(Boolean).join(", ")}{!t.doneAt && t.studyOn < today && <span className="ml-2 inline-block"><Chip tone="warning">From before</Chip></span>}</p>
                                        <span className="mt-1.5 flex items-center gap-3"><span className="block h-1.5 w-32 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-full bg-[#F87B1B]" style={{ width: `${Math.min(100, (t.spentMinutes * 100) / t.targetMinutes)}%` }} /></span><span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{t.spentMinutes} of {time(t.targetMinutes)}</span></span>
                                    </div>
                                    <span className="flex items-center gap-1">{!t.doneAt && timer?.taskId !== t.id && <Button size="xs" variant="outline" leftSection={<Play size={14} />} aria-label={`Start studying ${t.title}`} onClick={() => start(t)}>Start</Button>}<Button size="xs" variant="subtle" aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${t.title}`} onClick={() => remove(t)}><Trash1 size={15} /></Button></span>
                                </li>
                            ))}
                        </ul>
                    </ListCard>
                </div>
                <div className="space-y-6 max-lg:order-first">
                    <FocusTimer timer={timer} onChange={change} onFinish={finish} />
                    <Panel title="This week">
                        <p className="text-2xl font-bold tabular-nums text-[#11224E] dark:text-white">{time(total)}</p>
                        <ul className="mt-4 flex h-32 items-end gap-2" aria-label="Minutes studied each day">
                            {week.map((d) => <li key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${fmtDate(d.day)}: ${time(d.minutes)}`}><span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">{d.minutes || ""}</span><span className={`w-full max-w-8 rounded-t ${d.minutes ? "bg-[#11224E] dark:bg-[#F87B1B]" : "bg-slate-200 dark:bg-slate-700"}`} style={{ height: d.minutes ? `${Math.max(4, (d.minutes * 70) / most)}%` : 3 }} /><span className={`text-xs ${d.day === today ? "font-bold" : "text-slate-500 dark:text-slate-400"}`}>{new Date(`${d.day}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" })}<span className="sr-only">: {time(d.minutes)}</span></span></li>)}
                        </ul>
                    </Panel>
                </div>
            </div>
            {editing && <RecordForm title={old ? "Edit plan" : "Add to plan"} saveLabel="Save" initial={old ?? { studyOn: today, targetMinutes: 30 }} onClose={() => setEditing(null)}
                fields={[{ name: "title", label: "What will you study?", required: true, maxLength: 160, placeholder: "Bank reconciliation, exercise 4" }, { name: "subject", label: "Subject (optional)", maxLength: 80 }, { name: "studyOn", label: "Day", type: "date", required: true, half: true }, { name: "targetMinutes", label: "Minutes", type: "number", required: true, min: 5, max: 600, half: true }]}
                check={(v) => (!old && v.studyOn < today ? { studyOn: "Choose today or a later day." } : v.studyOn > addDays(today, 365) ? { studyOn: "Choose a day within a year." } : {})}
                onSave={async (v) => { const res = await run(old ? "PUT" : "POST", old ? `/student/study-tasks/${old.id}` : "/student/study-tasks", v, "Saved to your plan."); if (res) list.mutate(); return !!res; }} />}
        </Page>
    );
}
