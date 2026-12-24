"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { Plus } from "@tailgrids/icons";
import { ManagementTable } from "@/components/ManagementTable";
import { PrintSheet } from "@/components/PrintSheet";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { fmtDate } from "@/lib/format";
import { DocumentPaper, type OfficeDocument } from "./components/DocumentPaper";
import { KINDS, NewDocumentModal } from "./components/NewDocumentModal";

function CancelModal({ doc, onClose, onDone }: { doc: OfficeDocument; onClose: () => void; onDone: () => void }) {
    const { run, busy } = useAdminAction();
    const [reason, setReason] = useState("");
    const cancel = async () => { if (await run("POST", `/admin/office-documents/${doc.id}/cancel`, { reason }, "Document cancelled.")) { onDone(); onClose(); } };
    return (
        <Modal opened onClose={onClose} title={`Cancel ${doc.number}`} size="sm">
            <div className="flex flex-col gap-4">
                <p className="text-sm">It stays in the list as cancelled and can no longer be printed. Ask for the paper copy back.</p>
                <TextInput label="Reason" value={reason} onChange={setReason} />
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Keep it</Button><Button color="red" loading={!!busy} disabled={!reason.trim()} onClick={cancel}>Cancel document</Button></div>
            </div>
        </Modal>
    );
}

export default function OfficeDocumentsPage() {
    const { data, isLoading, mutate } = useAdminData<{ documents: OfficeDocument[] }>("/admin/office-documents");
    const [creating, setCreating] = useScreen("new-document", false);
    const [printing, setPrinting] = useState<OfficeDocument | null>(null);
    const [cancelling, setCancelling] = useScreen<OfficeDocument | null>("cancel-document", null);
    const kind = (d: OfficeDocument) => KINDS[d.kind]?.label ?? d.content.title;
    return (
        <div className="mx-auto w-full max-w-[1280px] p-6">
            <ManagementTable rows={data?.documents ?? []} isLoading={isLoading} getId={(d) => d.id} getSearchText={(d) => `${d.number} ${d.personName} ${kind(d)}`}
                searchPlaceholder="Search by number, name or document..." emptyMessage="No documents issued yet."
                toolbar={<Button leftSection={<Plus size={16} />} onClick={() => setCreating(true)}>New document</Button>}
                columns={[
                    { key: "n", label: "Number", render: (d) => <div><p className="font-semibold">{d.number}</p><p className="text-xs text-[var(--text-muted)]">{fmtDate(d.issuedAt)}</p></div> },
                    { key: "k", label: "Document", render: kind },
                    { key: "p", label: "Given to", render: (d) => d.personName },
                    { key: "s", label: "Status", render: (d) => d.cancelledAt ? <div><Chip tone="danger">Cancelled</Chip><p className="mt-1 text-xs text-[var(--text-muted)]">{d.cancelReason}</p></div> : <Chip tone="success">Issued</Chip> },
                    { key: "x", label: "", render: (d) => d.cancelledAt ? null : <div className="flex justify-end gap-2"><Button size="sm" variant="outline" color="gray" onClick={() => setPrinting(d)}>Print</Button><Button size="sm" variant="outline" color="red" onClick={() => setCancelling(d)}>Cancel</Button></div> },
                ]} />
            {creating && <NewDocumentModal onClose={() => setCreating(false)} onIssued={(d) => { setCreating(false); mutate(); setPrinting(d); }} />}
            {cancelling && <CancelModal doc={cancelling} onClose={() => setCancelling(null)} onDone={mutate} />}
            {printing && <PrintSheet onDone={() => setPrinting(null)}><DocumentPaper content={printing.content} number={printing.number} issuedAt={printing.issuedAt} /></PrintSheet>}
        </div>
    );
}
