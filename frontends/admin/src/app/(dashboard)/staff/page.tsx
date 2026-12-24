"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { Briefcase4, IdCard, Pencil1, Plus, Trash1, Wallet2 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { RecordForm } from "@/components/ui/RecordForm";
import { StatGrid, StatTile } from "@/components/ui/StatTile";
import { Page, Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { fmtDate, inr } from "@/lib/format";

interface Member { id: string; fullName: string; jobTitle: string; department: string | null; phone: string | null; email: string | null; joinedOn: string | null; leftOn: string | null; monthlySalary: number | null; notes: string | null }

export default function StaffPage() {
    const [status, setStatus] = useState("WORKING");
    const [editing, setEditing] = useScreen<Member | "new" | null>("staff", null, (id) => list.data?.staff.find((x) => x.id === id));
    const list = usePagedList<{ staff: Member[]; working: number; monthlySalaries: number }>("/admin/staff", { status }, 15);
    const { run } = usePortalAction();
    const confirm = useConfirm();
    const old = editing === "new" ? null : editing;
    const remove = async (m: Member) => { if (await confirm({ title: "Delete staff record", message: `Delete ${m.fullName}'s record? If they have left, set a leaving date instead and keep the record.`, confirmLabel: "Delete" }) && (await run("DELETE", `/admin/staff/${m.id}`, undefined, "Record deleted."))) list.mutate(); };
    return (
        <Page>
            <StatGrid>
                <StatTile label="Working now" value={list.data?.working ?? 0} hint="Office staff without a login" icon={<Briefcase4 />} />
                <StatTile label="Salaries each month" value={inr(list.data?.monthlySalaries ?? 0)} hint="From the records below" icon={<Wallet2 />} />
            </StatGrid>
            <ListCard list={list} placeholder="Search name, job or department" filtered={status === "LEFT"}
                filters={<><Tabs label="Show" value={status} onChange={setStatus} items={[{ value: "WORKING", label: "Working" }, { value: "LEFT", label: "Left" }, { value: "", label: "All" }]} /><Button className="sm:ml-auto" leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>Add staff</Button></>}
                empty={<EmptyState icon={<IdCard />} pose="wave" title="No staff records" description="Keep reception, accounts and support staff here. Teachers have their own page." action={<Button onClick={() => setEditing("new")}>Add staff</Button>} />}>
                <ul className={LIST}>
                    {list.data?.staff.map((m) => (
                        <li key={m.id} className={ROW}>
                            <div className="min-w-0 flex-1 basis-52"><p className="break-words font-semibold text-[#11224E] dark:text-white">{m.fullName}</p><p className={MUTED}>{[m.jobTitle, m.department].filter(Boolean).join(", ")}</p></div>
                            <div className="min-w-0 text-sm sm:w-56"><p>{m.phone}</p><p className={`truncate ${MUTED}`}>{m.email}</p></div>
                            <div className="text-sm sm:w-40"><p className="font-semibold tabular-nums">{m.monthlySalary != null && `${inr(m.monthlySalary)} a month`}</p><p className="text-xs text-slate-500 dark:text-slate-400">{m.leftOn ? `Left ${fmtDate(m.leftOn)}` : m.joinedOn && `Since ${fmtDate(m.joinedOn)}`}</p></div>
                            <span className="flex items-center gap-1">{m.leftOn && <Chip tone="neutral">Left</Chip>}<Button size="xs" variant="subtle" aria-label={`Edit ${m.fullName}`} onClick={() => setEditing(m)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Delete ${m.fullName}`} onClick={() => remove(m)}><Trash1 size={15} /></Button></span>
                        </li>
                    ))}
                </ul>
            </ListCard>
            {editing && (
                <RecordForm title={old ? "Edit staff record" : "Add staff"} saveLabel="Save record" initial={old ?? {}} onClose={() => setEditing(null)}
                    fields={[
                        { name: "fullName", label: "Name", required: true, maxLength: 120, half: true }, { name: "jobTitle", label: "Job title", required: true, maxLength: 80, half: true, placeholder: "Receptionist" },
                        { name: "department", label: "Department (optional)", maxLength: 80, half: true }, { name: "monthlySalary", label: "Monthly salary in ₹ (optional)", type: "number", min: 0, max: 10_000_000, half: true },
                        { name: "phone", label: "Phone number (optional)", type: "tel", half: true }, { name: "email", label: "Email (optional)", type: "email", half: true },
                        { name: "joinedOn", label: "Joined on (optional)", type: "date", half: true }, { name: "leftOn", label: "Left on (optional)", type: "date", half: true },
                        { name: "notes", label: "Notes (optional)", type: "textarea", maxLength: 1000 },
                    ]}
                    check={(v) => (v.joinedOn && v.leftOn && v.leftOn < v.joinedOn ? { leftOn: "This is before the joining date." } : {})}
                    onSave={async (v) => { const res = await run(old ? "PUT" : "POST", old ? `/admin/staff/${old.id}` : "/admin/staff", v, "Record saved."); if (res) list.mutate(); return !!res; }} />
            )}
        </Page>
    );
}
