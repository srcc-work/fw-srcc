"use client";
import { useScreen } from "@/hooks/useScreen";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Envelope1, Pencil1, Plus, Telephone1, Trash1, UserMultiple1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Textarea, TextInput } from "@/components/ui/FormFields";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { Modal } from "@/components/ui/Modal";
import { RecordForm } from "@/components/ui/RecordForm";
import { Page, Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { fmtDate, fmtDateTime, isoToday } from "@/lib/format";

interface Lead { id: string; fullName: string; phone: string | null; email: string | null; grade: string | null; interest: string | null; source: string; stage: string; ownerId: string | null; ownerName: string | null; followUpOn: string | null; lostReason: string | null; createdAt: string }
type LeadList = { leads: Lead[]; stageCounts: Record<string, number>; followUpsDue: number; owners: { id: string; name: string }[] };

const STAGES: { value: string; label: string; tone: ChipTone }[] = [
    { value: "NEW", label: "New", tone: "danger" }, { value: "CONTACTED", label: "Contacted", tone: "info" }, { value: "VISIT", label: "Visit planned", tone: "warning" },
    { value: "APPLIED", label: "Applied", tone: "brand" }, { value: "JOINED", label: "Joined", tone: "success" }, { value: "LOST", label: "Lost", tone: "neutral" },
];
const SOURCES = [["WEBSITE", "Website"], ["WALK_IN", "Walk-in"], ["PHONE", "Phone call"], ["REFERRAL", "Referral"], ["SOCIAL", "Social media"], ["OTHER", "Other"]].map(([value, label]) => ({ value, label }));
const name = (list: { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? v;
const closed = (l: Lead) => l.stage === "JOINED" || l.stage === "LOST";

function LeadForm({ lead, owners, onClose, onSaved }: { lead: Lead | null; owners: LeadList["owners"]; onClose: () => void; onSaved: () => void }) {
    const { run } = usePortalAction();
    return (
        <RecordForm title={lead ? "Edit enquiry" : "New enquiry"} saveLabel="Save enquiry" onClose={onClose} initial={lead ?? { stage: "NEW", source: "WALK_IN" }}
            fields={[
                { name: "fullName", label: "Name", required: true, maxLength: 120, half: true },
                { name: "grade", label: "Class (optional)", half: true, placeholder: "XI", maxLength: 40 },
                { name: "phone", label: "Phone number", type: "tel", half: true },
                { name: "email", label: "Email", type: "email", half: true },
                { name: "interest", label: "Interested in (optional)", placeholder: "Accounts and Economics", maxLength: 200 },
                { name: "source", label: "How they found us", type: "select", required: true, options: SOURCES, half: true },
                { name: "stage", label: "Stage", type: "select", required: true, options: STAGES, half: true },
                { name: "lostReason", label: "Why it was lost", required: true, maxLength: 200, when: (v) => v.stage === "LOST" },
                { name: "ownerId", label: "Who follows up (optional)", type: "select", options: owners.map((o) => ({ value: o.id, label: o.name })), half: true, when: (v) => !["JOINED", "LOST"].includes(v.stage) },
                { name: "followUpOn", label: "Next follow-up (optional)", type: "date", half: true, when: (v) => !["JOINED", "LOST"].includes(v.stage) },
                ...(lead ? [] : [{ name: "note", label: "First note (optional)", type: "textarea" as const, maxLength: 1000 }]),
            ]}
            check={(v) => (!String(v.phone ?? "").trim() && !String(v.email ?? "").trim() ? { phone: "Add a phone number or an email." } : {})}
            onSave={async (v) => { const res = await run(lead ? "PUT" : "POST", lead ? `/admin/leads/${lead.id}` : "/admin/leads", v, "Enquiry saved."); if (res) onSaved(); return !!res; }} />
    );
}

function LeadDetail({ lead, onClose, onChanged, onEdit }: { lead: Lead; onClose: () => void; onChanged: () => void; onEdit: () => void }) {
    const { data, mutate } = usePortalData<{ notes: { id: string; body: string; createdAt: string; authorName: string | null }[] }>(`/admin/leads/${lead.id}/notes`);
    const { run, busy } = usePortalAction();
    const [note, setNote] = useState(""), [followUpOn, setFollowUp] = useState(""), [problem, setProblem] = useState<string>();
    const [lostReason, setLost] = useState<string | null>(null);
    const move = async (stage: string) => {
        if (stage === lead.stage) return;
        if (stage === "LOST" && lostReason === null) { setLost(""); return; }
        if (await run("PATCH", `/admin/leads/${lead.id}/stage`, { stage, lostReason }, `Moved to ${name(STAGES, stage)}.`)) { setLost(null); onChanged(); }
    };
    const save = async () => {
        if (!note.trim()) { setProblem("Write what was said or agreed."); return; }
        if (await run("POST", `/admin/leads/${lead.id}/notes`, { body: note, followUpOn: closed(lead) ? null : followUpOn }, "Note saved.")) { setNote(""); setFollowUp(""); mutate(); onChanged(); }
    };
    return (
        <Modal opened onClose={onClose} title={lead.fullName} placement="drawer" size="md">
            <div className="flex flex-col gap-5">
                <div className="flex flex-wrap gap-2">
                    {lead.phone && <a href={`tel:${lead.phone}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-[#11224E] hover:border-[#11224E] dark:border-slate-700 dark:text-white"><Telephone1 size={15} /> {lead.phone}</a>}
                    {lead.email && <a href={`mailto:${lead.email}`} className="inline-flex min-h-10 min-w-0 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-[#11224E] hover:border-[#11224E] dark:border-slate-700 dark:text-white"><Envelope1 size={15} className="shrink-0" /> <span className="truncate">{lead.email}</span></a>}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    {[["Class", lead.grade], ["Interested in", lead.interest], ["Found us through", name(SOURCES, lead.source)], ["Asked on", fmtDate(lead.createdAt)], ["Follows up", lead.ownerName], ["Next follow-up", lead.followUpOn && fmtDate(lead.followUpOn)], ["Lost because", lead.lostReason]].map(([k, v]) => v && <div key={k} className="min-w-0"><dt className="text-xs text-slate-500 dark:text-slate-400">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}
                </dl>
                <div>
                    <Select label="Stage" data={STAGES} value={lostReason === null ? lead.stage : "LOST"} onChange={(v) => { if (v && v !== "LOST") setLost(null); if (v) move(v); }} />
                    {lostReason !== null && <div className="mt-3 flex items-end gap-2"><TextInput className="flex-1" label="Why it was lost" required value={lostReason} onChange={setLost} /><Button loading={busy} disabled={!lostReason.trim()} onClick={() => move("LOST")}>Save</Button></div>}
                </div>
                <div className="flex flex-wrap gap-2">
                    {!closed(lead) && <Link href={`/students?screen=new-student&lead=${lead.id}`} className="press inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#11224E] px-4 text-sm font-semibold text-white dark:bg-[#F87B1B]"><UserMultiple1 size={16} /> Add as a student</Link>}
                    <Button variant="outline" color="gray" leftSection={<Pencil1 size={15} />} onClick={onEdit}>Edit details</Button>
                </div>
                <section>
                    <h3 className="mb-2 font-bold text-[#11224E] dark:text-white">Notes</h3>
                    <Textarea placeholder="What was said or agreed?" value={note} onChange={(v) => { setNote(v); setProblem(undefined); }} error={problem} />
                    <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                        {!closed(lead) ? <TextInput label="Next follow-up (optional)" type="date" value={followUpOn} onChange={setFollowUp} /> : <span />}
                        <Button loading={busy} onClick={save}>Add note</Button>
                    </div>
                    <ol className="mt-4 flex flex-col gap-3">
                        {data?.notes.map((n) => <li key={n.id} className="rounded-xl bg-slate-100 px-4 py-3 text-sm dark:bg-slate-800"><p className="whitespace-pre-line break-words">{n.body}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{n.authorName ?? "Website form"}, {fmtDateTime(n.createdAt)}</p></li>)}
                        {data?.notes.length === 0 && <li className={MUTED}>No notes yet.</li>}
                    </ol>
                </section>
            </div>
        </Modal>
    );
}

function Enquiries() {
    const query = useSearchParams(), asked = query.get("stage") ?? "";
    const [stage, setStage] = useState(query.get("due") === "1" ? "DUE" : STAGES.some((s) => s.value === asked) ? asked : "");
    const [source, setSource] = useState<string | null>(null);
    const [editing, setEditing] = useScreen<Lead | "new" | null>("enquiry", null, (id) => list.data?.leads.find((x) => x.id === id));
    const [openLead, setOpenLead] = useScreen<Lead | null>("lead", null, (id) => list.data?.leads.find((x) => x.id === id));
    const due = stage === "DUE";
    const list = usePagedList<LeadList>("/admin/leads", { stage: due ? null : stage, due: due ? "1" : null, source }, 15);
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const counts = list.data?.stageCounts ?? {}, today = isoToday();
    const opened = openLead && (list.data?.leads.find((l) => l.id === openLead.id) ?? openLead);
    const refresh = async () => { const fresh = await list.mutate(); setOpenLead((o) => o && (fresh?.leads.find((l: Lead) => l.id === o.id) ?? null)); };
    const remove = async (l: Lead) => { if (await confirm({ title: "Delete enquiry", message: `Delete the enquiry from ${l.fullName} and all its notes?`, confirmLabel: "Delete" }) && (await run("DELETE", `/admin/leads/${l.id}`, undefined, "Enquiry deleted."))) list.mutate(); };
    return (
        <Page>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs label="Stage" value={stage} onChange={setStage} items={[
                    { value: "", label: "All", ...(due ? {} : { count: Object.values(counts).reduce((a, b) => a + b, 0) }) },
                    { value: "DUE", label: "To follow up", count: list.data?.followUpsDue ?? 0 },
                    ...STAGES.map((s) => ({ value: s.value, label: s.label, ...(due ? {} : { count: counts[s.value] ?? 0 }) })),
                ]} />
                <Button leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>New enquiry</Button>
            </div>
            <ListCard list={list} placeholder="Search name, phone or email" filtered={!!stage || !!source}
                filters={<Select placeholder="Any source" data={SOURCES} value={source} onChange={setSource} clearable className="w-full sm:w-48" />}
                empty={<EmptyState icon={<Telephone1 />} pose="wave" title="No enquiries yet" description="Messages from the website land here by themselves. Add walk-ins and phone calls too, so nobody is forgotten." action={<Button onClick={() => setEditing("new")}>New enquiry</Button>} />}>
                <ul className={LIST}>
                    {list.data?.leads.map((l) => {
                        const s = STAGES.find((x) => x.value === l.stage)!, late = !closed(l) && l.followUpOn && l.followUpOn <= today;
                        return (
                            <li key={l.id} className={ROW}>
                                <button type="button" onClick={() => setOpenLead(l)} className="min-w-0 flex-1 basis-52 text-left">
                                    <span className="block break-words font-semibold text-[#11224E] hover:underline dark:text-white">{l.fullName}</span>
                                    <span className={`block break-words ${MUTED}`}>{[l.phone ?? l.email, l.grade, l.interest].filter(Boolean).join(", ")}</span>
                                </button>
                                <span className="text-xs text-slate-500 dark:text-slate-400 sm:w-44">{name(SOURCES, l.source)}, {fmtDate(l.createdAt)}<br />{l.followUpOn && !closed(l) ? <span className={late ? "font-semibold text-red-700 dark:text-red-400" : ""}>Follow up {l.followUpOn === today ? "today" : fmtDate(l.followUpOn)}</span> : l.ownerName}</span>
                                <span className="flex items-center gap-1 sm:w-52 sm:justify-end"><Chip tone={s.tone}>{s.label}</Chip>
                                    <Button size="xs" variant="subtle" aria-label={`Edit ${l.fullName}`} onClick={() => setEditing(l)}><Pencil1 size={15} /></Button>
                                    <Button size="xs" variant="subtle" aria-label={`Delete ${l.fullName}`} onClick={() => remove(l)}><Trash1 size={15} /></Button></span>
                            </li>
                        );
                    })}
                </ul>
            </ListCard>
            {opened && <LeadDetail key={opened.id} lead={opened} onClose={() => setOpenLead(null)} onChanged={refresh} onEdit={() => setEditing(opened)} />}
            {editing && <LeadForm lead={editing === "new" ? null : editing} owners={list.data?.owners ?? []} onClose={() => setEditing(null)} onSaved={refresh} />}
        </Page>
    );
}

export default function EnquiriesPage() { return <Suspense><Enquiries /></Suspense>; }
