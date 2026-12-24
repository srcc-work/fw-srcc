"use client";
import { useState } from "react";
import { IdCard, Pencil1, Plus, Trash1, UserMultiple1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextInput } from "@/components/ui/FormFields";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { RecordForm } from "@/components/ui/RecordForm";
import { StatGrid, StatTile } from "@/components/ui/StatTile";
import { Page, Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { useScreen } from "@/hooks/useScreen";
import { fmtDateTime } from "@/lib/format";

interface Visitor { id: string; fullName: string; phone: string | null; purpose: string; toMeet: string | null; note: string | null; arrivedAt: string; leftAt: string | null }
const PURPOSES = [{ value: "ADMISSION", label: "Admission enquiry" }, { value: "PARENT", label: "Parent or guardian" }, { value: "INTERVIEW", label: "Interview" }, { value: "DELIVERY", label: "Delivery" }, { value: "SERVICE", label: "Repair or service" }, { value: "OTHER", label: "Other" }];

/** Reception's visitor book: who came, why, and who is still in the building. */
export default function VisitorsPage() {
    const [show, setShow] = useState("1"), [day, setDay] = useState("");
    const list = usePagedList<{ visitors: Visitor[]; inside: number; today: number }>("/admin/visitors", { inside: show, day }, 15);
    const [editing, setEditing] = useScreen<Visitor | "new" | null>("visitor", null, (id) => list.data?.visitors.find((v) => v.id === id));
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const old = editing === "new" ? null : editing;
    const left = async (v: Visitor) => { if (await run("POST", `/admin/visitors/${v.id}/left`, {}, `${v.fullName} has left.`)) list.mutate(); };
    const remove = async (v: Visitor) => { if (await confirm({ title: "Delete visitor", message: `Delete the entry for ${v.fullName}?`, confirmLabel: "Delete" }) && (await run("DELETE", `/admin/visitors/${v.id}`, undefined, "Entry deleted."))) list.mutate(); };
    return (
        <Page>
            <StatGrid>
                <StatTile label="In the building" value={list.data?.inside ?? 0} hint="Not marked as left" icon={<UserMultiple1 />} />
                <StatTile label="Visitors today" value={list.data?.today ?? 0} hint="Since midnight" icon={<IdCard />} />
            </StatGrid>
            <ListCard list={list} placeholder="Search name, phone or host" filtered={!!day}
                filters={<><Tabs label="Show" value={show} onChange={setShow} items={[{ value: "1", label: "In now" }, { value: "", label: "All" }]} /><label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">Day<TextInput type="date" className="w-40" value={day} onChange={setDay} /></label><Button className="sm:ml-auto" leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>New visitor</Button></>}
                empty={<EmptyState icon={<IdCard />} pose="wave" title={show ? "Nobody is visiting now" : "The visitor book is empty"} description="Write down who comes in, why, and who they are here to meet." action={<Button onClick={() => setEditing("new")}>New visitor</Button>} />}>
                <ul className={LIST}>
                    {list.data?.visitors.map((v) => (
                        <li key={v.id} className={ROW}>
                            <div className="min-w-0 flex-1 basis-52"><p className="break-words font-semibold text-[#11224E] dark:text-white">{v.fullName}</p><p className={MUTED}>{[PURPOSES.find((p) => p.value === v.purpose)?.label, v.toMeet && `to meet ${v.toMeet}`, v.phone].filter(Boolean).join(", ")}</p>{v.note && <p className="mt-0.5 break-words text-sm">{v.note}</p>}</div>
                            <div className="text-sm sm:w-56"><p>In: {fmtDateTime(v.arrivedAt)}</p><p className="text-slate-500 dark:text-slate-400">{v.leftAt ? `Out: ${fmtDateTime(v.leftAt)}` : <Chip tone="success">In the building</Chip>}</p></div>
                            <span className="flex items-center gap-1">{!v.leftAt && <Button size="xs" variant="outline" aria-label={`${v.fullName} has left`} onClick={() => left(v)}>Has left</Button>}<Button size="xs" variant="subtle" aria-label={`Edit ${v.fullName}`} onClick={() => setEditing(v)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${v.fullName}`} onClick={() => remove(v)}><Trash1 size={15} /></Button></span>
                        </li>
                    ))}
                </ul>
            </ListCard>
            {editing && <RecordForm title={old ? "Edit visitor" : "New visitor"} saveLabel={old ? "Save" : "Let in"} initial={old ?? { purpose: "ADMISSION" }} onClose={() => setEditing(null)}
                fields={[{ name: "fullName", label: "Name", required: true, maxLength: 120, half: true }, { name: "phone", label: "Phone number (optional)", type: "tel", half: true }, { name: "purpose", label: "Reason", type: "select", required: true, options: PURPOSES, half: true }, { name: "toMeet", label: "Who they came to meet (optional)", maxLength: 120, half: true }, { name: "note", label: "Note (optional)", type: "textarea", maxLength: 500, placeholder: "Vehicle or badge number" }]}
                onSave={async (v) => { const res = await run(old ? "PUT" : "POST", old ? `/admin/visitors/${old.id}` : "/admin/visitors", v, old ? "Entry saved." : "Visitor added."); if (res) list.mutate(); return !!res; }} />}
        </Page>
    );
}
