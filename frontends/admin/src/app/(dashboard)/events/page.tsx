"use client";
import { useScreen } from "@/hooks/useScreen";
import Link from "next/link";
import { useState } from "react";
import { CalendarTime, Pencil1, Plus, Trash1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { RecordForm } from "@/components/ui/RecordForm";
import { AUDIENCES, DATE_KINDS, type DateEntry } from "@/components/workspace/NoticeBoard";
import { Page, Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { addDays, dateRangeLabel, isoToday } from "@/lib/format";

const KINDS = Object.entries(DATE_KINDS).map(([value, k]) => ({ value, label: k.label }));

export default function EventsPage() {
    const [when, setWhen] = useState("NEXT");
    const [kind, setKind] = useState<string | null>(null);
    const [editing, setEditing] = useScreen<DateEntry | "new" | null>("date", null, (id) => list.data?.events.find((x) => x.id === id));
    const today = isoToday(), past = when === "PAST";
    const list = usePagedList<{ events: DateEntry[] }>("/calendar-events", { kind, from: past ? null : today, to: past ? addDays(today, -1) : null, past: past ? "1" : null }, 15);
    const { run } = usePortalAction();
    const [stillOn, setStillOn] = useState(0);
    const confirm = useConfirm();
    const old = editing === "new" ? null : editing;
    const remove = async (e: DateEntry) => { if (await confirm({ title: "Delete date", message: `Delete "${e.title}"? It disappears from every calendar.`, confirmLabel: "Delete" }) && (await run("DELETE", `/calendar-events/${e.id}`, undefined, "Date deleted."))) list.mutate(); };
    return (
        <Page>
            <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-300">Holidays, events and exams added here show on the timetable of everyone they are for.</p>
            {stillOn > 0 && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-sm"><strong>{stillOn} {stillOn === 1 ? "class is" : "classes are"} still on the timetable during that holiday.</strong> Move or cancel {stillOn === 1 ? "it" : "them"} so nobody comes in.</p>
                    <span className="flex gap-2"><Link href="/schedule" className="inline-flex min-h-9 items-center rounded-lg bg-[#11224E] px-3 text-sm font-semibold text-white dark:bg-[#F87B1B]">Open the timetable</Link><Button size="sm" variant="outline" color="gray" onClick={() => setStillOn(0)}>Close</Button></span>
                </div>
            )}
            <ListCard list={list} placeholder="Search dates" filtered={!!kind || past}
                filters={<><Tabs label="Show" value={when} onChange={setWhen} items={[{ value: "NEXT", label: "Coming up" }, { value: "PAST", label: "Past" }]} /><Select placeholder="Any type" data={KINDS} value={kind} onChange={setKind} clearable className="w-full sm:w-44" /><Button className="sm:ml-auto" leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>Add a date</Button></>}
                empty={<EmptyState icon={<CalendarTime />} pose="point" title="No dates yet" description="Start with the public holidays of this session." action={<Button onClick={() => setEditing("new")}>Add a date</Button>} />}>
                <ul className={LIST}>
                    {list.data?.events.map((e) => (
                        <li key={e.id} className={ROW}>
                            <div className="min-w-0 flex-1 basis-52"><p className="break-words font-semibold text-[#11224E] dark:text-white">{e.title}</p><p className={`break-words ${MUTED}`}>{[dateRangeLabel(e.startDate, e.endDate), e.details].filter(Boolean).join(". ")}</p></div>
                            <span className="text-sm text-slate-600 dark:text-slate-300">{AUDIENCES.find((a) => a.value === e.audience)?.label}</span>
                            <Chip tone={DATE_KINDS[e.kind].tone}>{DATE_KINDS[e.kind].label}</Chip>
                            <span className="flex gap-1"><Button size="xs" variant="subtle" aria-label={`Edit ${e.title}`} onClick={() => setEditing(e)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${e.title}`} onClick={() => remove(e)}><Trash1 size={15} /></Button></span>
                        </li>
                    ))}
                </ul>
            </ListCard>
            {editing && (
                <RecordForm title={old ? "Edit date" : "Add a date"} saveLabel="Save date" initial={old ?? { kind: "HOLIDAY", audience: "ALL" }} onClose={() => setEditing(null)}
                    fields={[
                        { name: "title", label: "Title", required: true, maxLength: 120, placeholder: "Republic Day" },
                        { name: "kind", label: "Type", type: "select", required: true, options: KINDS, half: true }, { name: "audience", label: "Who sees it", type: "select", required: true, options: AUDIENCES, half: true },
                        { name: "startDate", label: "First day", type: "date", required: true, half: true }, { name: "endDate", label: "Last day (same day if empty)", type: "date", half: true },
                        { name: "details", label: "Details (optional)", type: "textarea", maxLength: 1000 },
                    ]}
                    check={(v) => (v.endDate && v.startDate && v.endDate < v.startDate ? { endDate: "This is before the first day." } : {})}
                    onSave={async (v) => {
                        const res = await run(old ? "PUT" : "POST", old ? `/calendar-events/${old.id}` : "/calendar-events", v, "Date saved.");
                        if (res) setStillOn(res.classesStillOn);
                        if (res) list.mutate();
                        return !!res;
                    }} />
            )}
        </Page>
    );
}
