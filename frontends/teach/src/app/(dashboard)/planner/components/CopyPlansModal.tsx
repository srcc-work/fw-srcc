"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, Select, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useTeacherAction, useTeacherData } from "@/hooks/useTeacherApi";
import { dateRangeLabel } from "@/lib/format";
import { periodFor, periodLabel, shiftPeriod, type Scope } from "@/lib/planPeriod";

interface Plan { id: string; batchName: string; title: string; startDate: string; endDate: string }

/** Copies the teacher's own plans from an earlier period into the one on the planner. */
export function CopyPlansModal({ scope, day, onClose, onSaved }: { scope: Scope; day: string; onClose: () => void; onSaved: (copied: number, skipped: number) => void }) {
    const to = periodFor(scope, day);
    const [source, setSource] = useState(() => periodFor(scope, shiftPeriod(scope, day, -1)).start);
    const from = source ? periodFor(scope, source) : null;
    const same = from?.start === to.start;
    const { data, isLoading } = useTeacherData<{ plans: Plan[] }>(from && !same ? `/teacher/plans?scope=${scope}&from=${from.start}&to=${from.end}` : null);
    const { data: mine } = useTeacherData<{ batches: { id: string; name: string }[] }>("/teacher/batches");
    const { run, busy } = useTeacherAction();
    const [left, setLeft] = useState<string[]>([]); // plans unticked; everything else is copied
    const [batchId, setBatchId] = useState("same");
    const plans = from && !same ? data?.plans ?? [] : [];
    const chosen = plans.filter((p) => !left.includes(p.id));
    const save = async () => {
        const res = await run("POST", "/teacher/plans/copy", { planIds: chosen.map((p) => p.id), from: { startDate: from!.start, endDate: from!.end }, to: { startDate: to.start, endDate: to.end }, batchId: batchId === "same" ? null : batchId });
        if (res) { onSaved(res.copied, res.skipped); onClose(); }
    };
    return (
        <Modal opened onClose={onClose} title="Copy plans" size="sm">
            <div className="flex flex-col gap-4">
                <p className="text-sm">Copy into <strong>{periodLabel(scope, day)}</strong>. Copied plans start as Planned.</p>
                <TextInput label={scope === "DAILY" ? "Copy from" : "Copy from (any date in that period)"} type="date" required value={source} onChange={(v) => { setSource(v); setLeft([]); }} error={same ? "Choose a different period to copy from." : undefined} />
                {from && !same && (
                    <fieldset>
                        <legend className="mb-2 text-sm font-medium">{periodLabel(scope, source)}</legend>
                        {isLoading ? <p className="text-sm text-slate-600 dark:text-slate-300">Loading plans...</p> : plans.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-300">You have no plans here. Choose another date.</p> : (
                            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                {plans.map((p) => (
                                    <li key={p.id} className="px-4 py-3">
                                        <Checkbox label={p.title} checked={!left.includes(p.id)} onChange={(on) => setLeft(on ? left.filter((id) => id !== p.id) : [...left, p.id])} />
                                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{p.batchName}, {dateRangeLabel(p.startDate, p.endDate)}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </fieldset>
                )}
                <Select label="Into which batch" data={[{ value: "same", label: "The same batch as before" }, ...(mine?.batches ?? []).map((b) => ({ value: b.id, label: b.name }))]} value={batchId} onChange={(v) => setBatchId(v ?? "same")} />
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Close</Button><Button loading={busy} disabled={chosen.length === 0} onClick={save}>{chosen.length ? `Copy ${chosen.length} ${chosen.length === 1 ? "plan" : "plans"}` : "Copy plans"}</Button></div>
            </div>
        </Modal>
    );
}
