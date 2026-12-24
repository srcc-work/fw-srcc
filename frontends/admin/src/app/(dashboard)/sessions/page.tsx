"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import { CalendarTime, Copy1, Pencil1, Plus, Trash1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox, Select, Switch, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { dateRangeLabel } from "@/lib/format";

interface Session { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean; batchCount: number }

function SessionForm({ session, onClose, onSaved }: { session: Session | null; onClose: () => void; onSaved: () => void }) {
    const { run, busy } = useAdminAction();
    const year = new Date().getFullYear();
    const [form, setForm] = useState(session ?? { name: `${year}-${String(year + 1).slice(2)}`, startDate: `${year}-04-01`, endDate: `${year + 1}-03-31`, isCurrent: true });
    const save = async () => {
        const res = await run(session ? "PUT" : "POST", session ? `/admin/academic-sessions/${session.id}` : "/admin/academic-sessions", form, "Session saved.");
        if (res) { onSaved(); onClose(); }
    };
    return (
        <Modal opened onClose={onClose} title={session ? "Edit session" : "New session"} size="sm">
            <div className="flex flex-col gap-4">
                <TextInput label="Name" required value={form.name} onChange={(name) => setForm({ ...form, name })} />
                <div className="grid grid-cols-2 gap-3">
                    <TextInput label="Starts" type="date" required value={form.startDate} onChange={(startDate) => setForm({ ...form, startDate })} />
                    <TextInput label="Ends" type="date" required value={form.endDate} onChange={(endDate) => setForm({ ...form, endDate })} />
                </div>
                <Switch label="Current session" description="New batches and admissions go into this session." checked={form.isCurrent} onChange={(isCurrent) => setForm({ ...form, isCurrent })} />
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button loading={!!busy} onClick={save}>Save session</Button></div>
            </div>
        </Modal>
    );
}

function CopyForm({ target, sessions, onClose, onSaved }: { target: Session; sessions: Session[]; onClose: () => void; onSaved: () => void }) {
    const { run, busy } = useAdminAction();
    const sources = sessions.filter((s) => s.id !== target.id);
    const [sourceSessionId, setSource] = useState<string | null>(sources.find((s) => s.startDate < target.startDate)?.id ?? sources[0]?.id ?? null);
    const [opts, setOpts] = useState({ syllabus: true, plans: true, timetable: true });
    const [result, setResult] = useState<any>(null);
    const copy = async () => {
        const res = await run("POST", `/admin/academic-sessions/${target.id}/copy`, { sourceSessionId, ...opts });
        if (res) { setResult(res); onSaved(); }
    };
    return (
        <Modal opened onClose={onClose} title={`Copy into ${target.name}`} size="sm">
            {result ? (
                <div className="flex flex-col gap-3 text-sm">
                    <p>Copied {result.copied.batches} batches, {result.copied.topics} syllabus topics and {result.copied.plans} teaching plans.</p>
                    {result.skipped > 0 && <p>{result.skipped} batches were already in {target.name}, so they were left as they are.</p>}
                    {result.scheduleErrors.length > 0 && <p>The timetable could not be created for: {result.scheduleErrors.join(", ")}. Set it from the Batches page.</p>}
                    <div className="screen-actions"><Button onClick={onClose}>Done</Button></div>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    <Select label="Copy from" data={sources.map((s) => ({ value: s.id, label: `${s.name} (${s.batchCount} batches)` }))} value={sourceSessionId} onChange={setSource} />
                    <div className="flex flex-col gap-2">
                        <Checkbox label="Syllabus topics" checked={opts.syllabus} onChange={(syllabus) => setOpts({ ...opts, syllabus })} />
                        <Checkbox label="Teaching plans, with dates moved to the new session" checked={opts.plans} onChange={(plans) => setOpts({ ...opts, plans })} />
                        <Checkbox label="Weekly timetable" checked={opts.timetable} onChange={(timetable) => setOpts({ ...opts, timetable })} />
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">Batches keep their teacher, fee and settings. Students are not copied.</p>
                    <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button loading={!!busy} disabled={!sourceSessionId} onClick={copy}>Copy</Button></div>
                </div>
            )}
        </Modal>
    );
}

export default function SessionsPage() {
    const { data, isLoading, mutate } = useAdminData("/admin/academic-sessions");
    const { run, busy } = useAdminAction();
    const sessions: Session[] = data?.sessions ?? [];
    const current = sessions.find((s) => s.isCurrent);
    const [editing, setEditing] = useScreen<Session | "new" | null>("session", null, (id) => sessions.find((x) => x.id === id));
    const [copying, setCopying] = useScreen<Session | null>("copy-session", null, (id) => sessions.find((x) => x.id === id));
    const [deleting, setDeleting] = useState<Session | null>(null);
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[var(--text-muted)]">Each session holds its own batches. Copy last year&apos;s set-up into a new session to start the year.</p>
                <Button leftSection={<Plus size={16} />} onClick={() => setEditing("new")}>New session</Button>
            </div>
            {!!data?.unassignedBatches && current && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-4">
                    <p className="text-sm">{data.unassignedBatches} batches are not in any session, so they cannot be copied yet.</p>
                    <Button variant="outline" loading={!!busy} onClick={async () => { if (await run("POST", `/admin/academic-sessions/${current.id}/assign-batches`, {}, `Added to ${current.name}.`)) mutate(); }}>Add to {current.name}</Button>
                </div>
            )}
            {!isLoading && sessions.length === 0 ? (
                <EmptyState icon={<CalendarTime size={26} />} title="No sessions yet" description="Add your current academic session, for example 2026-27." action={<Button onClick={() => setEditing("new")}>New session</Button>} />
            ) : (
                <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-card)]">
                    {sessions.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                            <div className="min-w-0 flex-1">
                                <p className="flex items-center gap-2 font-semibold">{s.name}{s.isCurrent && <Chip tone="success">Current</Chip>}</p>
                                <p className="text-sm text-[var(--text-muted)]">{dateRangeLabel(s.startDate, s.endDate)} · {s.batchCount} batches</p>
                            </div>
                            <Button size="sm" variant="outline" leftSection={<Copy1 size={14} />} disabled={sessions.length < 2} onClick={() => setCopying(s)}>Copy into</Button>
                            <Button size="sm" variant="outline" color="gray" leftSection={<Pencil1 size={14} />} onClick={() => setEditing(s)}>Edit</Button>
                            <Button size="sm" variant="outline" color="red" leftSection={<Trash1 size={14} />} disabled={s.batchCount > 0} onClick={() => setDeleting(s)}>Delete</Button>
                        </li>
                    ))}
                </ul>
            )}
            {editing && <SessionForm session={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={mutate} />}
            {copying && <CopyForm target={copying} sessions={sessions} onClose={() => setCopying(null)} onSaved={mutate} />}
            <ConfirmModal opened={!!deleting} danger title="Delete session" message={`Delete ${deleting?.name}? It has no batches.`} confirmLabel="Delete" loading={!!busy} onClose={() => setDeleting(null)}
                onConfirm={async () => { if (await run("DELETE", `/admin/academic-sessions/${deleting!.id}`, undefined, "Session deleted.")) { setDeleting(null); mutate(); } }} />
        </div>
    );
}
