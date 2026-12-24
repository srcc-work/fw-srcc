"use client";
import { Paged } from "@/components/ui/Pager";
import { Chip } from "@/components/ui/Chip";
import { DOUBT_STATUSES, DOUBT_STATUS_TONE, type Doubt, type DoubtStatus } from "./types";

interface DoubtInboxProps {
    doubts: Doubt[];
    counts: Record<DoubtStatus | "ALL", number>;
    filter: DoubtStatus | "ALL";
    onFilter: (f: DoubtStatus | "ALL") => void;
    activeId: string | null;
    onSelect: (id: string) => void;
}

/** Queue as an inbox: status filter tabs with counts over a single
 * scrolling list. The selected doubt opens in the pane beside it. */
export function DoubtInbox({ doubts, counts, filter, onFilter, activeId, onSelect }: DoubtInboxProps) {
    const tabs: { id: DoubtStatus | "ALL"; label: string }[] = [{ id: "ALL", label: "All" }, ...DOUBT_STATUSES.map((s) => ({ id: s.status, label: s.label }))];

    return (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div role="tablist" aria-label="Doubt status" className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-800 no-scrollbar">
                {tabs.map((t) => (
                    <button
                        key={t.id}
                        role="tab"
                        type="button"
                        aria-selected={filter === t.id}
                        onClick={() => onFilter(t.id)}
                        className={`flex-1 px-2 sm:px-2.5 py-3 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                            filter === t.id ? "bg-[#11224E] text-white" : "text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                        }`}
                    >
                        {t.label} <span className="ml-1 tabular-nums opacity-70">{counts[t.id]}</span>
                    </button>
                ))}
            </div>
            {doubts.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-slate-500">Nothing in this view.</p>
            ) : (
                <Paged rows={doubts} size={15} resetKey={filter} focus={doubts.findIndex((d) => d.id === activeId)}>{(doubts) => (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[calc(100vh-14rem)] overflow-y-auto">
                    {doubts.map((d) => {
                        const active = d.id === activeId;
                        return (
                            <li key={d.id} id={`doubt-${d.id}`}>
                                <button
                                    type="button"
                                    onClick={() => onSelect(d.id)}
                                    className={`w-full text-left px-4 py-3.5 transition-colors ${active ? "bg-slate-100 dark:bg-slate-800" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"}`}
                                >
                                    <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{d.question}</p>
                                    <p className="mt-1 text-xs text-slate-500 truncate">
                                        {d.studentName} · {d.subject}
                                    </p>
                                    <div className="mt-2 flex items-center justify-between gap-2">
                                        <Chip tone={DOUBT_STATUS_TONE[d.status]}>{DOUBT_STATUSES.find((s) => s.status === d.status)?.label}</Chip>
                                        <span className="text-[11px] text-slate-400 tabular-nums">
                                            {new Date(d.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}
                                        </span>
                                    </div>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                )}</Paged>
            )}
        </div>
    );
}
