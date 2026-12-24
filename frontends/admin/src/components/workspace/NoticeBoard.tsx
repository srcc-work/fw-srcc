"use client";
// Identical in teach, class and admin: change all three.
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { CalendarTime, Megaphone1, Pencil1, Plus, Trash1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListCard, MUTED } from "@/components/ui/ListCard";
import { Panel } from "@/components/ui/Panel";
import { RecordForm } from "@/components/ui/RecordForm";
import { usePagedList, usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { PORTAL } from "@/hooks/usePortalToken";
import { dateRangeLabel, fmtDate, isoToday } from "@/lib/format";
import { Page, Tabs } from "./Page";

interface Notice { id: string; title: string; body: string; audience: string; pinned: boolean; expiresOn: string | null; createdAt: string; authorName: string | null }
export interface DateEntry { id: string; title: string; kind: string; startDate: string; endDate: string; audience: string; details: string | null }

const ADMIN = PORTAL === "ADMIN";
export const AUDIENCES = [{ value: "ALL", label: "Everyone" }, { value: "TEACHERS", label: "Teachers" }, { value: "STUDENTS", label: "Students" }];
export const DATE_KINDS: Record<string, { label: string; tone: ChipTone }> = { HOLIDAY: { label: "Holiday", tone: "success" }, EVENT: { label: "Event", tone: "brand" }, EXAM: { label: "Exam", tone: "warning" }, MEETING: { label: "Meeting", tone: "info" } };
const audienceName = (a: string) => AUDIENCES.find((x) => x.value === a)?.label ?? a;

/** Holidays and events still to come. */
export function UpcomingDates({ limit = 6 }: { limit?: number }) {
    const { data } = usePortalData<{ events: DateEntry[] }>(`/calendar-events?from=${isoToday()}&size=${limit}`);
    return (
        <Panel title="Holidays and events" href={ADMIN ? "/events" : undefined} linkLabel="Manage">
            {!data ? null : data.events.length === 0 ? <p className={MUTED}>No dates have been added.</p> : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.events.map((e) => (
                        <li key={e.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                            <span className="flex w-11 shrink-0 flex-col items-center rounded-lg bg-[#11224E] py-1.5 text-white dark:bg-slate-700">
                                <span className="text-base font-bold leading-none tabular-nums">{new Date(`${e.startDate}T00:00:00`).getDate()}</span>
                                <span className="mt-0.5 text-[11px]">{new Date(`${e.startDate}T00:00:00`).toLocaleDateString("en-IN", { month: "short" })}</span>
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-semibold">{e.title}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">{DATE_KINDS[e.kind]?.label}, {dateRangeLabel(e.startDate, e.endDate)}</p>
                                {e.details && <p className="mt-1 break-words text-xs text-slate-600 dark:text-slate-300">{e.details}</p>}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}

function NoticeForm({ notice, onClose, onSaved }: { notice: Notice | null; onClose: () => void; onSaved: () => void }) {
    const { run } = usePortalAction();
    return (
        <RecordForm title={notice ? "Edit notice" : "New notice"} saveLabel={notice ? "Save notice" : "Put up notice"} onClose={onClose}
            initial={notice ?? { audience: "ALL", notify: true }}
            fields={[
                { name: "title", label: "Title", required: true, maxLength: 120 },
                { name: "body", label: "Notice", type: "textarea", required: true, maxLength: 3000 },
                { name: "audience", label: "Who sees it", type: "select", required: true, options: AUDIENCES, half: true },
                { name: "expiresOn", label: "Last day (optional)", type: "date", half: true },
                { name: "pinned", label: "Keep at the top", type: "switch" },
                ...(notice ? [] : [{ name: "notify", label: "Send a notification as well", type: "switch" as const, description: "People who allowed WhatsApp get it there too." }]),
            ]}
            check={(v) => (!notice && v.expiresOn && v.expiresOn < isoToday() ? { expiresOn: "The last day cannot be in the past." } : {})}
            onSave={async (v) => { const res = await run(notice ? "PUT" : "POST", notice ? `/notices/${notice.id}` : "/notices", v, notice ? "Notice saved." : "Notice is up."); if (res) onSaved(); return !!res; }}
        />
    );
}

export function NoticeBoard() {
    const [show, setShow] = useState("CURRENT");
    const [editing, setEditing] = useScreen<Notice | "new" | null>("notice", null, (id) => list.data?.notices.find((x) => x.id === id));
    const list = usePagedList<{ notices: Notice[] }>("/notices", ADMIN ? { show } : {}, 8);
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const remove = async (n: Notice) => {
        if (await confirm({ title: "Delete notice", message: `Delete "${n.title}"? Nobody will see it any more.`, confirmLabel: "Delete" }) && (await run("DELETE", `/notices/${n.id}`, undefined, "Notice deleted."))) list.mutate();
    };
    return (
        <Page>
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <ListCard list={list} bare placeholder="Search notices"
                    filters={ADMIN && <>
                        <Tabs label="Show" value={show} onChange={setShow} items={[{ value: "CURRENT", label: "Up now" }, { value: "ENDED", label: "Ended" }]} />
                        <Button className="sm:ml-auto" leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>New notice</Button>
                    </>}
                    empty={<EmptyState icon={<Megaphone1 />} pose="sleep" title={show === "ENDED" ? "No ended notices" : "The board is empty"} description={ADMIN ? "Put up a notice for students, teachers or everyone." : "Notices from the office appear here."} action={ADMIN && show !== "ENDED" ? <Button onClick={() => setEditing("new")}>New notice</Button> : undefined} />}>
                    <ul className="flex flex-col gap-3">
                        {list.data?.notices.map((n) => (
                            <li key={n.id} className="raise rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <h2 className="min-w-0 flex-1 break-words text-base font-bold text-[#11224E] dark:text-white">{n.title}</h2>
                                    <span className="flex items-center gap-1.5">{n.pinned && <Chip tone="warning">Pinned</Chip>}{ADMIN && <Chip tone="info">{audienceName(n.audience)}</Chip>}</span>
                                </div>
                                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">{n.body}</p>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{[fmtDate(n.createdAt), n.authorName, n.expiresOn && `until ${fmtDate(n.expiresOn)}`].filter(Boolean).join(", ")}</p>
                                    {ADMIN && <span className="flex gap-1"><Button size="xs" variant="subtle" aria-label={`Edit ${n.title}`} onClick={() => setEditing(n)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${n.title}`} onClick={() => remove(n)}><Trash1 size={15} /></Button></span>}
                                </div>
                            </li>
                        ))}
                    </ul>
                </ListCard>
                <UpcomingDates />
            </div>
            {editing && <NoticeForm notice={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => list.mutate()} />}
        </Page>
    );
}

/** Pinned and recent notices, for the dashboards. Draws nothing when the board is empty. */
export function LatestNotices() {
    const { data } = usePortalData<{ notices: Notice[] }>("/notices?size=3&page=1");
    if (!data?.notices.length) return null;
    return (
        <Panel title="Notice board" href="/notices">
            <ul className="flex flex-col gap-3">
                {data.notices.map((n) => (
                    <li key={n.id} className="flex gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#11224E] text-white dark:bg-slate-700">{n.pinned ? <Megaphone1 size={15} /> : <CalendarTime size={15} />}</span>
                        <div className="min-w-0"><p className="truncate text-sm font-semibold">{n.title}</p><p className="line-clamp-2 break-words text-xs text-slate-500 dark:text-slate-400">{n.body}</p></div>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
