"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { CameraView } from "@/components/CameraView";
import { ManagementTable } from "@/components/ManagementTable";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Checkbox, Select, Switch, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { loadFaceReader, readFaces } from "@/lib/face";
import { fmtDate } from "@/lib/format";

interface Row { id: string; fullName: string; consentName: string | null; consentRelation: string | null; consentAt: string | null }
const POSES = ["Look straight at the camera", "Turn slightly to the left", "Turn slightly to the right"];

function EnrolModal({ student, onClose, onDone }: { student: Row; onClose: () => void; onDone: () => void }) {
    const { run, busy } = useAdminAction();
    const [consentName, setName] = useState("");
    const [consentRelation, setRelation] = useState<string | null>(null);
    const [agreed, setAgreed] = useState(false);
    const [camera, setCamera] = useState(false);
    const [video, setVideo] = useState<HTMLVideoElement | null>(null);
    const [shots, setShots] = useState<number[][]>([]);
    const [reading, setReading] = useState(false);
    const [note, setNote] = useState("");
    const capture = async () => {
        if (!video) return;
        setReading(true); setNote("Reading the face. The first time takes a little longer.");
        try {
            await loadFaceReader();
            const faces = await readFaces(video);
            if (faces.length === 0) setNote("No clear face was seen. Move closer and face the light.");
            else if (faces.length > 1) setNote("More than one person is in view. Only the student should be.");
            else if (faces[0].width < 120) setNote("The face is too far away. Move closer.");
            else { setShots((s) => [...s, faces[0].descriptor]); setNote(""); }
        } catch { setNote("The face reader could not start on this device. Try another computer or phone."); } finally { setReading(false); }
    };
    const save = async () => { if (await run("PUT", `/admin/face-profiles/${student.id}`, { consentConfirmed: agreed, consentName, consentRelation, descriptors: shots }, "Face attendance is set up.")) { onDone(); onClose(); } };
    return (
        <Modal opened onClose={onClose} title={student.fullName} size="md">
            {!camera ? (
                <div className="flex flex-col gap-4">
                    <p className="text-sm">Get written consent from a parent or guardian first and keep the signed form. Explain that a set of numbers describing the student&apos;s face is stored, not a photo, that it is used only for attendance, and that it can be deleted at any time.</p>
                    <TextInput label="Who gave consent" required value={consentName} onChange={setName} />
                    <Select label="Relation" required value={consentRelation} onChange={setRelation} data={["Father", "Mother", "Guardian", "Self (18 or older)"]} />
                    <Checkbox label="I have the signed consent form" checked={agreed} onChange={setAgreed} />
                    <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button disabled={!agreed || !consentName.trim() || !consentRelation} onClick={() => setCamera(true)}>Open camera</Button></div>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    <CameraView onReady={setVideo} facing="user" />
                    <p role="status" className="text-sm font-semibold">{note || (shots.length < POSES.length ? `${shots.length + 1} of ${POSES.length}: ${POSES[shots.length]}` : "All done. Save to finish.")}</p>
                    <div className="screen-actions">
                        {shots.length > 0 && <Button variant="outline" color="gray" onClick={() => { setShots([]); setNote(""); }}>Start again</Button>}
                        {shots.length < POSES.length ? <Button loading={reading} disabled={!video} onClick={capture}>Capture</Button> : <Button loading={!!busy} onClick={save}>Save</Button>}
                    </div>
                </div>
            )}
        </Modal>
    );
}

export default function FaceAttendancePage() {
    const { data, isLoading, mutate } = useAdminData<{ enabled: boolean; configured: boolean; students: Row[] }>("/admin/face-profiles");
    const { run, busy } = useAdminAction();
    const [enrol, setEnrol] = useScreen<Row | null>("face-setup", null);
    const [remove, setRemove] = useState<Row | null>(null);
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            {data && !data.configured && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700"><b>Face attendance is not set up on the server.</b> It needs an encryption key before any student can be added.</p>}
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700">
                <Switch label="Allow teachers to use face scan" description="Teachers always check the list before saving. ID card scan works either way." checked={data?.enabled ?? false} disabled={!data?.configured || !!busy} onChange={async (enabled) => { if (await run("PUT", "/admin/face-settings", { enabled }, enabled ? "Face scan is on." : "Face scan is off.")) mutate(); }} />
                <p className="text-sm text-[var(--text-muted)]">{data ? `${data.students.filter((s) => s.consentAt).length} of ${data.students.length} students set up` : ""}</p>
            </section>
            <ManagementTable rows={data?.students ?? []} isLoading={isLoading} getId={(s) => s.id} getSearchText={(s) => s.fullName} searchPlaceholder="Search students..." emptyMessage="No students yet."
                columns={[
                    { key: "n", label: "Student", render: (s) => <p className="font-semibold">{s.fullName}</p> },
                    { key: "s", label: "Face scan", render: (s) => <Chip tone={s.consentAt ? "success" : "neutral"}>{s.consentAt ? "Set up" : "Not set up"}</Chip> },
                    { key: "c", label: "Consent", render: (s) => (s.consentAt ? <div><p>{s.consentName} ({s.consentRelation})</p><p className="text-xs text-[var(--text-muted)]">{fmtDate(s.consentAt)}</p></div> : "-") },
                    { key: "a", label: "", render: (s) => <div className="flex justify-end gap-2"><Button size="xs" variant="outline" disabled={!data?.configured} onClick={() => setEnrol(s)}>{s.consentAt ? "Capture again" : "Set up"}</Button>{s.consentAt && <Button size="xs" variant="outline" color="red" onClick={() => setRemove(s)}>Delete</Button>}</div> },
                ]} />
            {enrol && <EnrolModal student={enrol} onClose={() => setEnrol(null)} onDone={mutate} />}
            <ConfirmModal opened={!!remove} onClose={() => setRemove(null)} title="Delete face data" message={`Delete the stored face data for ${remove?.fullName}? They will be marked by ID card or by hand.`} confirmLabel="Delete" danger loading={!!busy} onConfirm={async () => { if (await run("DELETE", `/admin/face-profiles/${remove!.id}`, undefined, "Face data deleted.")) { setRemove(null); mutate(); } }} />
        </div>
    );
}
