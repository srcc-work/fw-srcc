"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Search1, ChevronLeft } from "@tailgrids/icons";

interface DirectoryWorkspaceProps<T> {
    rows: T[];
    getId: (row: T) => string;
    getSearchText: (row: T) => string;
    searchPlaceholder: string;
    emptyMessage: string;
    isLoading?: boolean;
    /** Compact list row content (identity line + one secondary line). */
    renderRow: (row: T) => ReactNode;
    selectedId: string | null;
    onSelect: (id: string | null) => void;
    /** Inline detail for the selected row (fills the right pane). */
    detail: ReactNode;
    /** Small action strip above the detail pane (moderation menu etc). */
    detailToolbar?: (row: T) => ReactNode;
    /** Prompt shown in the right pane when nothing is selected. */
    idleTitle: string;
    idleHint: string;
}

/**
 * Master-detail split for people directories: a searchable ruled roster on the
 * left, the selected record rendered inline on the right. Below `lg` only one
 * pane shows at a time (roster, or the record with a Back control) - no
 * modal/drawer on row click.
 */
export function DirectoryWorkspace<T>({
    rows,
    getId,
    getSearchText,
    searchPlaceholder,
    emptyMessage,
    isLoading,
    renderRow,
    selectedId,
    onSelect,
    detail,
    detailToolbar,
    idleTitle,
    idleHint,
}: DirectoryWorkspaceProps<T>) {
    const [query, setQuery] = useState("");
    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((r) => getSearchText(r).toLowerCase().includes(q));
    }, [rows, query, getSearchText]);
    const selectedRow = useMemo(
        () => (selectedId ? rows.find((r) => getId(r) === selectedId) ?? null : null),
        [rows, selectedId, getId],
    );

    return (
        <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:h-[calc(100vh-300px)] lg:min-h-[520px]">
            <aside
                className={`min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40 ${
                    selectedId ? "hidden lg:flex" : "flex"
                }`}
            >
                <div className="relative shrink-0 border-b border-slate-200 p-3 dark:border-slate-800">
                    <Search1 className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={searchPlaceholder}
                        aria-label={searchPlaceholder}
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#11224E] dark:border-slate-800 dark:bg-slate-900/50"
                    />
                </div>
                <div className="flex shrink-0 items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <span>{visible.length === rows.length ? `${rows.length} total` : `${visible.length} of ${rows.length}`}</span>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                    {isLoading ? (
                        <div className="flex justify-center py-12">
                            <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                        </div>
                    ) : visible.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-slate-500">{emptyMessage}</p>
                    ) : (
                        <ul className="divide-y divide-slate-200 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                            {visible.map((row) => {
                                const id = getId(row);
                                const active = id === selectedId;
                                return (
                                    <li key={id}>
                                        <button
                                            type="button"
                                            onClick={() => onSelect(id)}
                                            aria-current={active ? "true" : undefined}
                                            className={`w-full px-4 py-3 text-left transition-colors ${
                                                active
                                                    ? "bg-[#11224E] text-white"
                                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                            }`}
                                        >
                                            {renderRow(row)}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </aside>

            <section
                className={`min-h-[480px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:min-h-0 dark:border-slate-800 dark:bg-slate-900/40 ${
                    selectedId ? "flex" : "hidden lg:flex"
                }`}
            >
                {selectedId ? (
                    <>
                        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => onSelect(null)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-[#11224E] hover:bg-slate-100 lg:invisible dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                                <ChevronLeft size={16} />
                                Back to list
                            </button>
                            {selectedRow && detailToolbar?.(selectedRow)}
                        </div>
                        <div className="min-h-0 flex-1">{detail}</div>
                    </>
                ) : (
                    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
                        <p className="text-base font-semibold text-[#11224E] dark:text-white">{idleTitle}</p>
                        <p className="mt-1 max-w-xs text-sm text-slate-500">{idleHint}</p>
                    </div>
                )}
            </section>
        </div>
    );
}
