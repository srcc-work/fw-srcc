"use client";
import type { BatchLiveState } from "@/lib/batchLiveState";
import { liveTag, type TeacherBatch } from "./batchUtils";

interface BatchListProps {
    batches: TeacherBatch[];
    selectedId: string | null;
    liveById: Record<string, BatchLiveState | undefined>;
    onSelect: (id: string) => void;
}

/** Selectable rail - one dense row per batch. The detail lives in the
 * workspace beside it, so picking a batch never opens a modal. */
export function BatchList({ batches, selectedId, liveById, onSelect }: BatchListProps) {
    return (
        <ul
            role="listbox"
            aria-label="Batches"
            className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
            {batches.map((b) => {
                const active = b.id === selectedId;
                const tag = liveTag(b, liveById[b.id]);
                const enrolled = b.students?.length ?? b.studentCount ?? 0;
                return (
                    <li key={b.id} id={`batch-${b.id}`} role="option" aria-selected={active}>
                        <button
                            type="button"
                            onClick={() => onSelect(b.id)}
                            className={`w-full text-left px-4 py-3.5 transition-colors ${
                                active ? "bg-[#11224E] text-white" : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <p className={`text-sm font-bold truncate ${active ? "text-white" : "text-[#11224E] dark:text-white"}`}>
                                    {b.grade} {b.subject}
                                </p>
                                {tag && (
                                    <span
                                        className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                                        style={{ backgroundColor: tag.color }}
                                    >
                                        {tag.label}
                                    </span>
                                )}
                            </div>
                            <p className={`mt-0.5 text-xs truncate ${active ? "text-white/70" : "text-slate-500 dark:text-slate-400"}`}>
                                {b.name}
                                {b.sectionName ? ` · Section ${b.sectionName}` : ""}
                                {b.isCompleted ? " · Completed" : ""}
                            </p>
                            <p className={`mt-1.5 text-xs tabular-nums ${active ? "text-white/70" : "text-slate-500 dark:text-slate-400"}`}>
                                {enrolled} enrolled
                            </p>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
