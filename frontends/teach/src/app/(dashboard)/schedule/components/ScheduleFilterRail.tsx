"use client";
import { Search1 } from "@tailgrids/icons";
import { TextInput } from "@/components/ui/FormFields";

export type ScheduleStatusFilter = "ALL" | "SCHEDULED" | "COMPLETED" | "EXPIRED";

interface ScheduleFilterRailProps {
    search: string;
    onSearch: (v: string) => void;
    batches: { value: string; label: string }[];
    batchFilter: string | null;
    onBatch: (v: string | null) => void;
    status: ScheduleStatusFilter;
    onStatus: (v: ScheduleStatusFilter) => void;
}

const STATUS_OPTIONS: { value: ScheduleStatusFilter; label: string }[] = [
    { value: "ALL", label: "Everything" },
    { value: "SCHEDULED", label: "Upcoming and live" },
    { value: "COMPLETED", label: "Completed" },
    { value: "EXPIRED", label: "Expired" },
];

function OptionRow({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={active}
            onClick={onClick}
            className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                active
                    ? "bg-[#11224E] text-white font-semibold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
        >
            <span className="truncate">{label}</span>
        </button>
    );
}

/** Filters as a persistent side rail rather than a crowded top bar. On
 * narrow screens it folds into a disclosure above the content. */
export function ScheduleFilterRail({ search, onSearch, batches, batchFilter, onBatch, status, onStatus }: ScheduleFilterRailProps) {
    const body = (
        <div className="space-y-6">
            <TextInput
                placeholder="Search classes"
                leftSection={<Search1 size={14} />}
                value={search}
                onChange={onSearch}
            />
            <div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Batch</p>
                <div role="radiogroup" aria-label="Batch" className="space-y-0.5">
                    <OptionRow active={batchFilter === null} label="All batches" onClick={() => onBatch(null)} />
                    {batches.map((b) => (
                        <OptionRow key={b.value} active={batchFilter === b.value} label={b.label} onClick={() => onBatch(b.value)} />
                    ))}
                </div>
            </div>
            <div>
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">Status</p>
                <div role="radiogroup" aria-label="Status" className="space-y-0.5">
                    {STATUS_OPTIONS.map((o) => (
                        <OptionRow key={o.value} active={status === o.value} label={o.label} onClick={() => onStatus(o.value)} />
                    ))}
                </div>
            </div>
        </div>
    );

    return (
        <>
            <aside className="hidden lg:block w-[248px] shrink-0 border-r border-slate-200 dark:border-slate-800 p-5">{body}</aside>
            <details className="lg:hidden border-b border-slate-200 dark:border-slate-800 px-4 py-3">
                <summary className="cursor-pointer text-sm font-semibold text-[#11224E] dark:text-white">Filters</summary>
                <div className="pt-4">{body}</div>
            </details>
        </>
    );
}
