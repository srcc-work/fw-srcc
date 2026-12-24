"use client";
// Identical in teach, class and admin: change all three.
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { Pencil1, Plus, Rocket1, ThumbsUp2, Trash1 } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { ListCard, MUTED } from "@/components/ui/ListCard";
import { Pager } from "@/components/ui/Pager";
import { RecordForm, type FormField } from "@/components/ui/RecordForm";
import { BAND_BUTTON } from "@/components/ui/WelcomeBand";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { PORTAL } from "@/hooks/usePortalToken";
import { fmtDate } from "@/lib/format";
import { Page, Tabs } from "./Page";

interface Idea {
    id: string; title: string; details: string | null; area: string; status: string; reply: string | null; targetMonth: string | null;
    releaseNote: string | null; releasedAt: string | null; createdAt: string; votes: number; voted: boolean; mine: boolean; authorName: string | null;
}
type IdeaList = { ideas: Idea[]; statusCounts: Record<string, number> };

const ADMIN = PORTAL === "ADMIN";
const AREAS = [["CLASSES", "Classes and timetable"], ["TESTS", "Tests and homework"], ["FEES", "Fees and payments"], ["MESSAGES", "Messages and doubts"], ["REPORTS", "Reports"], ["LIBRARY", "Library and study room"], ["WEBSITE", "Website"], ["OTHER", "Something else"]].map(([value, label]) => ({ value, label }));
const STATUS: Record<string, { label: string; tone: ChipTone }> = {
    NEW: { label: "New", tone: "neutral" }, PLANNED: { label: "Planned", tone: "info" }, BUILDING: { label: "Being built", tone: "warning" },
    RELEASED: { label: "Ready", tone: "success" }, DECLINED: { label: "Not planned", tone: "neutral" },
};
const monthName = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const areaName = (a: string) => AREAS.find((x) => x.value === a)?.label ?? a;

const IDEA_FIELDS: FormField[] = [
    { name: "title", label: "Your idea in one line", required: true, maxLength: 120, placeholder: "Show the week's homework on one page" },
    { name: "area", label: "What it is about", type: "select", required: true, options: AREAS },
    { name: "details", label: "What would it help you do? (optional)", type: "textarea", maxLength: 2000 },
];
const PLAN_FIELDS: FormField[] = [
    { name: "status", label: "Status", type: "select", required: true, half: true, options: Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })) },
    { name: "targetMonth", label: "Planned for (optional)", type: "month", half: true, when: (v) => ["PLANNED", "BUILDING"].includes(v.status) },
    { name: "releaseNote", label: "What changed, for the What's new page", type: "textarea", required: true, maxLength: 1000, when: (v) => v.status === "RELEASED" },
    { name: "reply", label: "Reply to the person who asked (optional)", type: "textarea", maxLength: 1000 },
];

function IdeaForm({ idea, onClose, onSaved }: { idea: Idea | null; onClose: () => void; onSaved: () => void }) {
    const { run } = usePortalAction();
    return (
        <RecordForm
            title={idea ? "Edit idea" : ADMIN ? "New idea" : "Share an idea"} saveLabel={idea || ADMIN ? "Save idea" : "Send idea"}
            fields={ADMIN ? [...IDEA_FIELDS, ...PLAN_FIELDS] : IDEA_FIELDS} initial={idea ?? (ADMIN ? { status: "NEW" } : {})} onClose={onClose}
            onSave={async (values) => {
                const res = await run(idea ? "PUT" : "POST", idea ? `/ideas/${idea.id}` : "/ideas", values, idea ? "Idea saved." : ADMIN ? "Idea added." : "Thank you. The office can see your idea now.");
                if (res) onSaved();
                return !!res;
            }}
        />
    );
}

function VoteButton({ idea, onDone }: { idea: Idea; onDone: () => void }) {
    const { run, busy } = usePortalAction();
    const closed = ["RELEASED", "DECLINED"].includes(idea.status);
    return (
        <button type="button" disabled={closed || busy} aria-pressed={idea.voted} aria-label={`${idea.voted ? "Take back your vote for" : "Vote for"} ${idea.title}, ${idea.votes} votes`}
            onClick={async () => { if (await run("PUT", `/ideas/${idea.id}/vote`, { voted: !idea.voted })) onDone(); }}
            className={`flex h-14 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border text-sm font-bold tabular-nums transition-colors disabled:cursor-default ${idea.voted ? "border-[#11224E] bg-[#11224E] text-white dark:border-[#F87B1B] dark:bg-[#F87B1B]" : "border-slate-200 text-[#11224E] enabled:hover:border-[#11224E] dark:border-slate-700 dark:text-white dark:enabled:hover:border-[#F87B1B]"}`}>
            <ThumbsUp2 size={16} />{idea.votes}
        </button>
    );
}

function Ideas({ onEdit, refreshRoadmap }: { onEdit: (i: Idea | "new") => void; refreshRoadmap: () => void }) {
    const [status, setStatus] = useState("");
    const [area, setArea] = useState<string | null>(null);
    const [sort, setSort] = useState("top");
    const list = usePagedList<IdeaList>("/ideas", { status, area, sort, mine: status === "MINE" ? "1" : null, ...(status === "MINE" ? { status: null } : {}) }, 10);
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const counts = list.data?.statusCounts ?? {};
    const all = Object.values(counts).reduce((a, b) => a + b, 0);
    const remove = async (i: Idea) => {
        if (!(await confirm({ title: "Delete idea", message: `Delete "${i.title}" and its ${i.votes} ${i.votes === 1 ? "vote" : "votes"}?`, confirmLabel: "Delete" }))) return;
        if (await run("DELETE", `/ideas/${i.id}`, undefined, "Idea deleted.")) { list.mutate(); refreshRoadmap(); }
    };
    return (
        <>
            <Tabs label="Status" value={status} onChange={setStatus} items={[
                { value: "", label: "All", ...(status === "MINE" ? {} : { count: all }) },
                ...(ADMIN ? [] : [{ value: "MINE", label: "Mine" }]),
                ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label, ...(status === "MINE" ? {} : { count: counts[value] ?? 0 }) })),
            ]} />
            <ListCard list={list} placeholder="Search ideas" filtered={!!status || !!area} bare
                filters={<>
                    <Select placeholder="Any subject" data={AREAS} value={area} onChange={setArea} clearable className="w-full sm:w-56" />
                    <Select data={[{ value: "top", label: "Most votes first" }, { value: "new", label: "Newest first" }]} value={sort} onChange={(v) => setSort(v ?? "top")} className="w-full sm:w-48" />
                </>}
                empty={<EmptyState pose="point" title="No ideas yet" description={ADMIN ? "Ideas from students and teachers appear here, with votes. You can add your own too." : "What would make this easier for you? Your idea goes straight to the office."} action={<Button onClick={() => onEdit("new")}>{ADMIN ? "Add an idea" : "Share an idea"}</Button>} />}>
                <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {list.data?.ideas.map((i) => (
                        <li key={i.id} className="raise flex min-w-0 gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                            <VoteButton idea={i} onDone={() => { list.mutate(); refreshRoadmap(); }} />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                    <h3 className="min-w-0 break-words font-semibold text-[#11224E] dark:text-white">{i.title}</h3>
                                    <Chip tone={STATUS[i.status].tone}>{STATUS[i.status].label}</Chip>
                                </div>
                                {i.details && <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-sm text-slate-600 dark:text-slate-300">{i.details}</p>}
                                {i.reply && <p className="mt-2 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"><span className="font-semibold">Office: </span>{i.reply}</p>}
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{[areaName(i.area), i.mine ? "Your idea" : i.authorName, fmtDate(i.createdAt), i.targetMonth && `planned for ${monthName(i.targetMonth)}`].filter(Boolean).join(", ")}</p>
                                    {(ADMIN || (i.mine && i.status === "NEW")) && (
                                        <span className="flex gap-1">
                                            <Button size="xs" variant="subtle" aria-label={`Edit ${i.title}`} onClick={() => onEdit(i)}><Pencil1 size={15} /></Button>
                                            <Button size="xs" variant="subtle" aria-label={`Delete ${i.title}`} onClick={() => remove(i)}><Trash1 size={15} /></Button>
                                        </span>
                                    )}
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            </ListCard>
        </>
    );
}

function RoadmapColumn({ status, hint, onEdit, list }: { status: string; hint: string; onEdit: (i: Idea) => void; list: ReturnType<typeof usePagedList<IdeaList>> }) {
    return (
        <section className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <h2 className="flex items-center justify-between px-1 font-bold text-[#11224E] dark:text-white">{STATUS[status].label}<span className="text-sm tabular-nums text-slate-500">{list.data ? list.total : ""}</span></h2>
            <p className="mb-3 px-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
            <ul className="flex flex-col gap-2.5">
                {list.data?.ideas.map((i) => (
                    <li key={i.id} className="raise rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                        <p className="break-words text-sm font-semibold text-[#11224E] dark:text-white">{i.title}</p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{[areaName(i.area), `${i.votes} ${i.votes === 1 ? "vote" : "votes"}`, status === "RELEASED" ? i.releasedAt && fmtDate(i.releasedAt) : i.targetMonth && monthName(i.targetMonth)].filter(Boolean).join(", ")}</p>
                        {ADMIN && <Button size="xs" variant="outline" className="mt-2.5" onClick={() => onEdit(i)}>Update</Button>}
                    </li>
                ))}
                {list.data && list.total === 0 && <li className="rounded-xl border border-dashed border-slate-300 px-3 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">Nothing here yet</li>}
            </ul>
            <Pager page={list.page} size={list.size} total={list.total} onPage={list.setPage} className="mt-auto" />
        </section>
    );
}

function WhatsNew({ list }: { list: ReturnType<typeof usePagedList<IdeaList>> }) {
    return (
        <ListCard list={list} bare empty={<EmptyState pose="sleep" title="Nothing new yet" description={ADMIN ? "Set an idea to Ready and write what changed. It appears here for everyone." : "Improvements are announced here as soon as they are ready."} />}>
            <ol className="flex flex-col gap-3">
                {list.data?.ideas.map((i) => (
                    <li key={i.id} className="raise flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                        <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-[#F87B1B] text-white sm:flex"><Rocket1 size={18} /></span>
                        <div className="min-w-0">
                            <p className={MUTED}>{i.releasedAt && fmtDate(i.releasedAt)}, {areaName(i.area)}</p>
                            <h3 className="mt-0.5 break-words font-bold text-[#11224E] dark:text-white">{i.title}</h3>
                            <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700 dark:text-slate-200">{i.releaseNote}</p>
                        </div>
                    </li>
                ))}
            </ol>
        </ListCard>
    );
}

/** Ideas with votes, the roadmap made from them, and what has been finished. */
export function IdeasBoard() {
    const [tab, setTab] = useState("ideas");
    const [editing, setEditing] = useScreen<Idea | "new" | null>("idea", null);
    const [round, setRound] = useState(0); // remounts the list after an edit made from another tab
    const planned = usePagedList<IdeaList>("/ideas", { status: "PLANNED" }, 8);
    const building = usePagedList<IdeaList>("/ideas", { status: "BUILDING" }, 8);
    const released = usePagedList<IdeaList>("/ideas", { status: "RELEASED", sort: "new" }, 8);
    const refresh = () => { planned.mutate(); building.mutate(); released.mutate(); };
    return (
        <Page>
            <section className="raise flex items-center gap-5 rounded-3xl bg-[#11224E] p-5 text-white dark:bg-[#152a5e] sm:p-7">
                <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold sm:text-2xl">{ADMIN ? "Decide what gets better next" : "Help us make this better"}</h2>
                    <p className="mt-1 max-w-xl text-sm text-white/80">{ADMIN ? "Students and teachers send ideas and vote. Plan the ones that matter, and tell everyone when they are ready." : "Send an idea, or vote for one you like. You can follow it here until it is ready."}</p>
                    <button type="button" className={`${BAND_BUTTON} mt-4`} onClick={() => setEditing("new")}><Plus size={16} /> {ADMIN ? "Add an idea" : "Share an idea"}</button>
                </div>
                <Mascot pose="point" size={118} onNavy className="hidden -scale-x-100 sm:block" />
            </section>
            <Tabs label="View" value={tab} onChange={setTab} items={[{ value: "ideas", label: "Ideas" }, { value: "roadmap", label: "Roadmap" }, { value: "new", label: "What's new" }]} />
            {tab === "ideas" && <Ideas key={round} onEdit={setEditing} refreshRoadmap={refresh} />}
            {tab === "roadmap" && (
                <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
                    <RoadmapColumn status="PLANNED" hint="Agreed, not started" list={planned} onEdit={setEditing} />
                    <RoadmapColumn status="BUILDING" hint="Being worked on now" list={building} onEdit={setEditing} />
                    <RoadmapColumn status="RELEASED" hint="Finished, newest first" list={released} onEdit={setEditing} />
                </div>
            )}
            {tab === "new" && <WhatsNew list={released} />}
            {editing && <IdeaForm idea={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { refresh(); setRound((n) => n + 1); }} />}
        </Page>
    );
}
