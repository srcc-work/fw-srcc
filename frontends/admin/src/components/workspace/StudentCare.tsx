"use client";
// Identical in teach and admin: change both.
import { useState } from "react";
import { HandShake } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { LIST, ListCard, MUTED, ROW } from "@/components/ui/ListCard";
import { Modal } from "@/components/ui/Modal";
import { RecordForm } from "@/components/ui/RecordForm";
import { usePagedList, usePortalAction } from "@/hooks/usePortalApi";
import { useScreen } from "@/hooks/useScreen";
import { fmtDate, inr } from "@/lib/format";
import { Page, Tabs } from "./Page";
import { ReportCard } from "./ReportCard";

type Reason = "ATTENDANCE" | "MARKS" | "HOMEWORK" | "FEES";
interface Student { id: string; name: string; batches: string; attendance: number | null; held: number; marks: number | null; tests: number; homeworkMissed: number; owed?: number; toldAt: string | null; reasons: Reason[] }
interface Care { students: Student[]; counts: Partial<Record<Reason | "ALL", number>>; rules: { days: number; attendanceBelow: number; minClasses: number; marksBelow: number; homeworkMissed: number } }
const LABEL: Record<Reason, string> = { ATTENDANCE: "Low attendance", MARKS: "Low marks", HOMEWORK: "Homework missed", FEES: "Fees overdue" };

/** A first draft of the message, from the reasons the student is listed for. */
function draft(s: Student) {
    const lines = [s.reasons.includes("ATTENDANCE") && `your attendance is ${s.attendance}%`, s.reasons.includes("MARKS") && `your average in recent tests is ${s.marks}%`, s.reasons.includes("HOMEWORK") && `${s.homeworkMissed} homework tasks were not handed in`, s.reasons.includes("FEES") && "a fee installment is past its date"].filter(Boolean);
    return `Dear ${s.name.split(" ")[0]}, ${lines.join(", and ")}. Please meet us this week so that we can help.`;
}

export function StudentCare() {
    const [reason, setReason] = useState("");
    const list = usePagedList<Care>("/student-care", { reason }, 15);
    const find = (id: string) => list.data?.students.find((s) => s.id === id);
    const [writing, setWriting] = useScreen<Student | null>("message", null, find);
    const [card, setCard] = useScreen<string | null>("report-card", null, (id) => id);
    const { run } = usePortalAction();
    const c = list.data?.counts ?? {}, r = list.data?.rules;
    return (
        <Page>
            {r && <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-300">Listed over the last {r.days} days: attendance below {r.attendanceBelow}% (from {r.minClasses} classes), test average below {r.marksBelow}%, or {r.homeworkMissed} or more homework tasks missed{"FEES" in c ? ", and anyone with an overdue fee" : ""}.</p>}
            <ListCard list={list} placeholder="Search name or batch" filtered={!!reason}
                filters={<Tabs label="Reason" value={reason} onChange={setReason} items={[{ value: "", label: "All", count: c.ALL }, ...(Object.keys(LABEL) as Reason[]).filter((k) => k !== "FEES" || "FEES" in c).map((k) => ({ value: k, label: LABEL[k], count: c[k] }))]} />}
                empty={<EmptyState icon={<HandShake />} pose="cheer" title="Everyone is on track" description="Students appear here when attendance, marks or homework slip, so help comes early." />}>
                <ul className={LIST}>
                    {list.data?.students.map((s) => (
                        <li key={s.id} className={ROW}>
                            <div className="min-w-0 flex-1 basis-52"><p className="break-words font-semibold text-[#11224E] dark:text-white">{s.name}</p><p className={MUTED}>{s.batches}</p>{s.toldAt && <p className="text-xs text-slate-500 dark:text-slate-400">Last message {fmtDate(s.toldAt)}</p>}</div>
                            <div className="flex flex-wrap gap-1.5 sm:w-72">{s.reasons.map((x) => <Chip key={x} tone={x === "ATTENDANCE" || x === "FEES" ? "danger" : "warning"}>{x === "ATTENDANCE" ? `Attendance ${s.attendance}%` : x === "MARKS" ? `Marks ${s.marks}%` : x === "HOMEWORK" ? `${s.homeworkMissed} homework missed` : `${inr(s.owed ?? 0)} overdue`}</Chip>)}</div>
                            <span className="flex gap-1.5"><Button size="xs" variant="outline" aria-label={`Report card of ${s.name}`} onClick={() => setCard(s.id)}>Report card</Button><Button size="xs" aria-label={`Write to ${s.name}`} onClick={() => setWriting(s)}>Write</Button></span>
                        </li>
                    ))}
                </ul>
            </ListCard>
            {writing && <RecordForm title={`Write to ${writing.name}`} saveLabel="Send message" initial={{ message: draft(writing) }} fields={[{ name: "message", label: "Message", type: "textarea", required: true, maxLength: 500 }]} onClose={() => setWriting(null)}
                onSave={async (v) => { const res = await run("POST", `/student-care/${writing.id}/message`, v, "Message sent."); if (res) list.mutate(); return !!res; }}><p className={MUTED}>It goes to the student's notifications, and to WhatsApp if they allowed it.</p></RecordForm>}
            {card && <Modal opened onClose={() => setCard(null)} title="Report card" size="xl"><ReportCard studentId={card} /></Modal>}
        </Page>
    );
}
