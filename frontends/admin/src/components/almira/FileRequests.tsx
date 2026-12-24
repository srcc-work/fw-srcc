"use client";
// Identical in teach and admin: change both.
import { useState } from "react";
import { FileText, Plus } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea, TextInput } from "@/components/ui/FormFields";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { PORTAL } from "@/hooks/usePortalToken";
import { useScreen } from "@/hooks/useScreen";
import { fmtDate, isoToday } from "@/lib/format";
import { AlmiraPicker } from "./AlmiraPicker";
import { PickList, type AlmiraOptions } from "./shared";

interface FileRequest { id: string; title: string; note: string | null; dueOn: string | null; status: "OPEN" | "SENT" | "DONE"; itemId: string | null; itemName: string | null; personName: string; askedByName: string }
const OFFICE = PORTAL === "ADMIN";

function AskScreen({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const { data } = usePortalData<AlmiraOptions>("/almira/options");
    const { run, busy } = usePortalAction();
    const [title, setTitle] = useState(""), [note, setNote] = useState(""), [dueOn, setDueOn] = useState(""), [people, setPeople] = useState<string[]>([]);
    const [error, setError] = useState<{ title?: string; people?: string; dueOn?: string }>({});
    const teachers = (data?.people ?? []).filter((p) => p.role === "Teacher");
    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        const found = { title: title.trim() ? undefined : "Write what you need.", people: people.length ? undefined : "Choose at least one teacher.", dueOn: dueOn && dueOn < isoToday() ? "The date cannot be in the past." : undefined };
        setError(found);
        if (Object.values(found).some(Boolean)) return;
        if (await run("POST", "/almira/requests", { title, note, dueOn, people }, people.length === 1 ? "The teacher has been told." : `${people.length} teachers have been told.`)) { onSaved(); onClose(); }
    };
    return (
        <Modal opened onClose={onClose} title="Ask for a file" description="Each teacher gets a notification and sends the file from their Almira." size="md">
            <form noValidate onSubmit={save} className="flex flex-col gap-5">
                <TextInput label="What you need" required placeholder="PAN card, Term 1 question paper" value={title} onChange={(v) => { setTitle(v); setError((x) => ({ ...x, title: undefined })); }} error={error.title} />
                <TextInput label="Needed by (optional)" type="date" value={dueOn} onChange={setDueOn} error={error.dueOn} />
                <Textarea label="Note (optional)" value={note} onChange={setNote} />
                <div><PickList label="From" items={teachers} chosen={people} onChange={(p) => { setPeople(p); setError((x) => ({ ...x, people: undefined })); }} empty="No teachers yet." />
                    <div className="mt-2 flex items-center justify-between gap-3">{error.people ? <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error.people}</p> : <span />}{teachers.length > 1 && <Button type="button" size="xs" variant="subtle" onClick={() => { setPeople(people.length === teachers.length ? [] : teachers.map((t) => t.id)); setError((x) => ({ ...x, people: undefined })); }}>{people.length === teachers.length ? "Clear" : "Choose all"}</Button>}</div></div>
                <div className="screen-actions"><Button type="button" variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Ask</Button></div>
            </form>
        </Modal>
    );
}

export function FileRequests({ onOpen }: { onOpen: (id: string) => void }) {
    const [status, setStatus] = useState("");
    const list = usePagedList<{ requests: FileRequest[] }>("/almira/requests", { status }, 15);
    const [asking, setAsking] = useScreen("ask-file", false);
    const [sending, setSending] = useScreen<FileRequest | null>("send-file", null, (id) => list.data?.requests.find((r) => r.id === id));
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const remove = async (r: FileRequest) => { if (await confirm({ title: "Delete request", message: `Stop asking ${r.personName} for "${r.title}"? A file already sent stays in their Almira.`, confirmLabel: "Delete" }) && (await run("DELETE", `/almira/requests/${r.id}`, undefined, "Request deleted."))) list.mutate(); };
    const close = async (r: FileRequest, again: boolean) => { if (await run("POST", `/almira/requests/${r.id}/close`, { again }, again ? "Asked again." : "Marked as received.")) list.mutate(); };
    return (
        <>
            <ListCard list={list} filtered={!!status}
                filters={<><Tabs label="Show" value={status} onChange={setStatus} items={[{ value: "", label: "All" }, { value: "OPEN", label: "Waiting" }, { value: "SENT", label: "Sent" }, { value: "DONE", label: "Received" }]} />{OFFICE && <Button className="sm:ml-auto" leftSection={<Plus size={16} />} onClick={() => setAsking(true)}>Ask for a file</Button>}</>}
                empty={<EmptyState icon={<FileText />} pose="wave" title="No file requests" description={OFFICE ? "Collect ID copies, certificates or question papers from teachers in one place." : "When the office needs a document from you, it appears here."} action={OFFICE ? <Button onClick={() => setAsking(true)}>Ask for a file</Button> : undefined} />}>
                <ul className={LIST}>
                    {list.data?.requests.map((r) => {
                        const late = r.status === "OPEN" && !!r.dueOn && r.dueOn < isoToday();
                        return (
                            <li key={r.id} className={ROW}>
                                <div className="min-w-0 flex-1 basis-56"><p className="break-words font-semibold text-[#11224E] dark:text-white">{r.title}</p><p className={MUTED}>{[OFFICE ? `From ${r.personName}` : `For ${r.askedByName}`, r.dueOn && `needed by ${fmtDate(r.dueOn)}`].filter(Boolean).join(", ")}</p>{r.note && <p className="mt-1 break-words text-sm">{r.note}</p>}</div>
                                <Chip tone={r.status === "DONE" ? "success" : r.status === "SENT" ? "info" : late ? "danger" : "warning"}>{r.status === "DONE" ? "Received" : r.status === "SENT" ? "Sent" : late ? "Late" : "Waiting"}</Chip>
                                <span className="flex flex-wrap gap-1.5">
                                    {r.itemId && <Button size="xs" variant="outline" onClick={() => onOpen(r.itemId!)}>Open file</Button>}
                                    {!OFFICE && r.status !== "DONE" && <Button size="xs" onClick={() => setSending(r)}>{r.status === "SENT" ? "Send another" : "Send a file"}</Button>}
                                    {OFFICE && r.status === "SENT" && <><Button size="xs" onClick={() => close(r, false)}>Received</Button><Button size="xs" variant="outline" onClick={() => close(r, true)}>Ask again</Button></>}
                                    {OFFICE && <Button size="xs" variant="subtle" aria-label={`Delete request ${r.title} from ${r.personName}`} onClick={() => remove(r)}>Delete</Button>}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </ListCard>
            {asking && <AskScreen onClose={() => setAsking(false)} onSaved={() => list.mutate()} />}
            {sending && <AlmiraPicker title={`Send: ${sending.title}`} description={`${sending.askedByName} will be able to open the file you choose, and nothing else.`} onClose={() => setSending(null)}
                onPick={async (f) => { if (await run("POST", `/almira/requests/${sending.id}/send`, { itemId: f.id }, "Sent to the office.")) { setSending(null); list.mutate(); } }} />}
        </>
    );
}
