"use client";
import { Pencil1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Batch } from "../types";
import { orderedDays, batchWeeklyHours } from "../utils";

/** One batch's week: which days, what time, who teaches. */
export function ScheduleDrawer({ batch, cohortName, onClose, onEdit }: { batch: Batch; cohortName?: string; onClose: () => void; onEdit?: (batch: Batch) => void }) {
    const days = orderedDays(batch.availability);
    const facts = [["Hours a week", batchWeeklyHours(batch)], ["Days a week", days.length], ["Teacher", batch.teacherName || "Not assigned"]];
    return (
        <Modal opened onClose={onClose} title={batch.name} description={[cohortName, batch.sectionName && `Section ${batch.sectionName}`, "weekly timings"].filter(Boolean).join(", ")} size="md">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 break-words font-bold text-[#11224E] dark:text-white">{value}</dd></div>)}
            </dl>
            {days.length === 0 ? <EmptyState title="No weekly timings yet" description="Edit the batch to add its days and times." /> : (
                <ul className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {days.map(({ day, slots }) => (
                        <li key={day} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 px-4 py-3.5 text-sm">
                            <span className="font-bold capitalize text-[#11224E] dark:text-white">{day}</span>
                            <ul className="space-y-1.5">{slots.map((s, i) => <li key={i} className="flex flex-wrap justify-between gap-x-4 text-slate-600 dark:text-slate-300"><span>{batch.subject}</span><span className="font-semibold tabular-nums text-[#11224E] dark:text-white">{s.from} to {s.to}</span></li>)}</ul>
                        </li>
                    ))}
                </ul>
            )}
            {onEdit && <div className="screen-actions"><Button leftSection={<Pencil1 size={16} />} onClick={() => onEdit(batch)}>Edit this batch</Button></div>}
        </Modal>
    );
}
