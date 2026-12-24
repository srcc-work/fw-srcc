"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { DateInput, Select, Textarea, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { DocumentPaper, type DocumentContent, type OfficeDocument } from "./DocumentPaper";

type Field = "purpose" | "fromDate" | "toDate" | "subject" | "name" | "phone" | "toMeet";
type Kind = { label: string; about: "student" | "teacher" | "visitor"; fields: Partial<Record<Field, string>>; required?: Field[]; hint?: string };

export const KINDS: Record<string, Kind> = {
    BONAFIDE: { label: "Bonafide certificate", about: "student", fields: { purpose: "Needed for (optional)" } },
    ADMISSION: { label: "Admission letter", about: "student", fields: { fromDate: "Admission date" }, hint: "Leave the date empty to use the date on the admission form." },
    FEE_STATEMENT: { label: "Fee statement", about: "student", fields: {}, hint: "Lists every installment, what is paid and what is left." },
    NO_DUES: { label: "No dues certificate", about: "student", fields: {}, hint: "Checks fees, study room charges and library books first." },
    CHARACTER: { label: "Character certificate", about: "student", fields: { fromDate: "Student since", purpose: "Needed for (optional)" }, hint: "Leave the date empty to use the date on the admission form." },
    LEAVING: { label: "Leaving certificate", about: "student", fields: { fromDate: "Admission date", toDate: "Last day", purpose: "Reason for leaving" }, required: ["toDate", "purpose"], hint: "Leave the admission date empty to use the one on the admission form." },
    EXPERIENCE: { label: "Experience certificate", about: "teacher", fields: { subject: "Subject taught", fromDate: "Joining date", toDate: "Last working day (empty if still working)" }, required: ["subject", "fromDate"] },
    GATE_PASS: { label: "Visitor gate pass", about: "visitor", fields: { name: "Visitor's name", phone: "Phone (optional)", toMeet: "Person to meet", purpose: "Reason for visit" }, required: ["name", "toMeet", "purpose"] },
};
const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");

export function NewDocumentModal({ onClose, onIssued }: { onClose: () => void; onIssued: (d: OfficeDocument) => void }) {
    const { data: students } = useAdminData("/admin/batch-form-data");
    const { data: teachers } = useAdminData("/admin/teachers-directory");
    const { run, busy } = useAdminAction();
    const [kind, setKind] = useState("BONAFIDE");
    const [personId, setPerson] = useState<string | null>(null);
    const [find, setFind] = useState("");
    const [values, setValues] = useState<Partial<Record<Field | "remarks", string>>>({});
    // The preview belongs to exactly these inputs: any change drops it, so what is issued is what was seen.
    const [preview, setPreview] = useState<DocumentContent | null>(null);
    const k = KINDS[kind];
    const people = ((k.about === "teacher" ? teachers?.teachers : students?.students) ?? []) as { id: string; fullName: string; email: string }[];
    const word = find.trim().toLowerCase();
    const shown = people.filter((p) => p.id === personId || `${p.fullName} ${p.email}`.toLowerCase().includes(word));
    const set = (f: Field | "remarks", v: string) => { setValues((p) => ({ ...p, [f]: v })); setPreview(null); };
    const ready = (k.about === "visitor" || personId) && (k.required ?? []).every((f) => values[f]?.trim());
    const body = { kind, personId, remarks: values.remarks, ...Object.fromEntries(Object.keys(k.fields).map((f) => [f, values[f as Field]])) };
    const showPreview = async () => { const res = await run("POST", "/admin/office-documents/preview", body); if (res) setPreview(res.document.content); };
    const issue = async () => { const res = await run("POST", "/admin/office-documents", body, "Document issued."); if (res) onIssued(res.document); };
    return (
        <Modal opened onClose={onClose} title="New document" size="lg" placement="drawer">
            <div className="flex flex-col gap-4">
                <Select label="Document" data={Object.entries(KINDS).map(([value, v]) => ({ value, label: v.label }))} value={kind}
                    onChange={(v) => { const next = v ?? "BONAFIDE"; if (KINDS[next].about !== k.about) setPerson(null); setKind(next); setValues({}); setPreview(null); }} />
                {k.about !== "visitor" && people.length > 10 && <TextInput label={`Find a ${k.about}`} placeholder="Type part of a name or email" value={find} onChange={setFind} />}
                {k.about !== "visitor" && (
                    <Select key={k.about} label={k.about === "teacher" ? "Teacher" : "Student"} placeholder={`Choose a ${k.about}`} data={shown.map((p) => ({ value: p.id, label: `${p.fullName} (${p.email})` }))} value={personId} onChange={(v) => { setPerson(v); setPreview(null); }} />
                )}
                {k.hint && <p className="text-xs text-[var(--text-muted)]">{k.hint}</p>}
                <div className="grid gap-4 sm:grid-cols-2">
                    {(Object.entries(k.fields) as [Field, string][]).map(([f, label]) => f === "fromDate" || f === "toDate"
                        ? <DateInput key={f} label={label} required={k.required?.includes(f)} value={values[f] ? new Date(`${values[f]}T00:00:00`) : null} onChange={(d) => set(f, iso(d))} />
                        : <TextInput key={f} label={label} required={k.required?.includes(f)} value={values[f] ?? ""} onChange={(v) => set(f, v)} />)}
                </div>
                <Textarea label="Anything to add (optional)" minRows={2} value={values.remarks ?? ""} onChange={(v) => set("remarks", v)} />
                {preview && <DocumentPaper content={preview} />}
                <div className="flex justify-end gap-2">
                    <Button variant="outline" color="gray" onClick={onClose}>Cancel</Button>
                    {preview ? <Button loading={!!busy} onClick={issue}>Issue and print</Button> : <Button loading={!!busy} disabled={!ready} onClick={showPreview}>Preview</Button>}
                </div>
            </div>
        </Modal>
    );
}
