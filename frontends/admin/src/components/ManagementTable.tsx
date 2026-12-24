"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Search1, Folder1, ChevronLeft, ChevronRight } from "@tailgrids/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox } from "@/components/ui/FormFields";
import { colors } from "@/theme/tokens";

export interface ManagementTableColumn<T> {
    key: string;
    label: string;
    render: (row: T) => ReactNode;
}

/**
 * Generic search + paginated table for admin management pages (students,
 * teachers, cohorts) - columns and row actions are fully
 * caller-supplied so this stays reusable across different data shapes.
 * Renders as ONE bordered surface: toolbar (search + optional filters +
 * count) on top, quiet column header, hairline-separated rows, and a
 * footer pager (range + prev/next) - one change here reaches every admin
 * list page that consumes it.
 */
export function ManagementTable<T>({
    rows,
    columns,
    getId,
    getSearchText,
    renderActions,
    onRowClick,
    searchPlaceholder = "Search...",
    emptyMessage = "No results found.",
    pageSize = 10,
    selectable = false,
    selectedIds,
    onSelectionChange,
    highlightId,
    isLoading = false,
    toolbar,
}: {
    rows: T[];
    columns: ManagementTableColumn<T>[];
    getId: (row: T) => string;
    getSearchText: (row: T) => string;
    renderActions?: (row: T) => ReactNode;
    onRowClick?: (row: T) => void;
    searchPlaceholder?: string;
    emptyMessage?: string;
    pageSize?: number;
    // Opt-in row-selection mode (checkboxes) - used by the Broadcasts recipient
    // picker. Omitted by every other caller, which renders exactly as before.
    selectable?: boolean;
    selectedIds?: Set<string>;
    onSelectionChange?: (ids: Set<string>) => void;
    // Row id to jump-to-page and flash, e.g. from a notification's `?highlight=` param.
    highlightId?: string;
    // True while the initial fetch for `rows` hasn't resolved yet - renders
    // skeleton rows instead of the empty state, so a slow fetch doesn't
    // flash "No results found" before real data arrives.
    isLoading?: boolean;
    // Optional filter controls rendered inside the table card, right of the search box.
    toolbar?: ReactNode;
}) {
    const [search, setSearch] = useState("");
    const [wantedPage, setPage] = useState(1);
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const filtered = useMemo(() => {
        if (!search.trim()) return rows;
        const q = search.toLowerCase();
        return rows.filter((r) => getSearchText(r).toLowerCase().includes(q));
    }, [rows, search, getSearchText]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(wantedPage, totalPages); // rows can disappear while a late page is open
    const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

    useEffect(() => {
        if (!highlightId) return;
        const idx = filtered.findIndex((r) => getId(r) === highlightId);
        if (idx === -1) return;
        setPage(Math.floor(idx / pageSize) + 1);
        const el = document.getElementById(`row-${highlightId}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, filtered.length]);

    const allSelected = filtered.length > 0 && filtered.every((r) => selectedIds?.has(getId(r)));

    const rangeStart = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
    const rangeEnd = Math.min(page * pageSize, filtered.length);

    const head = (
        <thead style={{ borderBottom: `1px solid ${c.border}`, backgroundColor: c.surface }}>
            <tr>
                {selectable && (
                    <th className="w-10 px-4 py-2.5">
                        <Checkbox
                            checked={allSelected}
                            onChange={(checked) => {
                                if (!onSelectionChange) return;
                                const next = new Set(selectedIds);
                                filtered.forEach((r) => {
                                    if (checked) next.add(getId(r));
                                    else next.delete(getId(r));
                                });
                                onSelectionChange(next);
                            }}
                        />
                    </th>
                )}
                {columns.map((col) => (
                    <th key={col.key} className="px-4 py-2.5 text-xs font-semibold whitespace-nowrap" style={{ color: c.textMuted }}>
                        {col.label}
                    </th>
                ))}
                {renderActions && <th className="px-4 py-2.5" />}
            </tr>
        </thead>
    );

    return (
        <div className="raise rounded-2xl overflow-hidden" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
            <div className="flex items-center gap-3 flex-wrap px-4 py-3" style={{ borderBottom: `1px solid ${c.border}` }}>
                <div className="relative flex-1" style={{ minWidth: 200, maxWidth: 340 }}>
                    <Search1 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: c.textMuted }} />
                    <input
                        type="search"
                        aria-label={searchPlaceholder}
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                        placeholder={searchPlaceholder}
                        className="w-full rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:ring-2"
                        style={{ backgroundColor: c.surface, border: `1px solid ${c.border}`, color: c.textPrimary }}
                    />
                </div>
                {toolbar && <div className="flex items-center gap-2 flex-wrap">{toolbar}</div>}
                {!toolbar && (
                    <p className="ml-auto text-xs font-medium tabular-nums" style={{ color: c.textMuted }}>
                        {filtered.length} {filtered.length === 1 ? "result" : "results"}
                    </p>
                )}
            </div>

            {isLoading && rows.length === 0 ? (
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse" style={{ minWidth: 600 }}>
                        {head}
                        <tbody>
                            {Array.from({ length: 5 }, (_, i) => (
                                <tr key={i} style={{ borderTop: i === 0 ? undefined : `1px solid ${c.border}` }}>
                                    {columns.map((col) => (
                                        <td key={col.key} className="px-4 py-3.5">
                                            <div className="h-3.5 rounded-full animate-pulse" style={{ backgroundColor: c.border, width: `${55 + ((i * 13 + col.key.length * 7) % 35)}%` }} />
                                        </td>
                                    ))}
                                    {renderActions && (
                                        <td className="px-4 py-3.5">
                                            <div className="h-3.5 w-16 rounded-full animate-pulse" style={{ backgroundColor: c.border }} />
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : filtered.length === 0 ? (
                <div className="p-4">
                    <EmptyState icon={<Folder1 />} title={emptyMessage} className="!border-0 !bg-transparent" />
                </div>
            ) : (
                <>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse" style={{ minWidth: 600 }}>
                            {head}
                            <tbody>
                                {pageRows.map((row, idx) => {
                                    const id = getId(row);
                                    const isHighlighted = id === highlightId;
                                    return (
                                        <tr
                                            key={id}
                                            id={`row-${id}`}
                                            onClick={onRowClick ? () => onRowClick(row) : undefined}
                                            className={onRowClick ? "cursor-pointer" : ""}
                                            style={{ borderTop: idx === 0 ? undefined : `1px solid ${c.border}`, backgroundColor: isHighlighted ? colors.primary + "14" : "transparent", transition: "background-color 0.3s" }}
                                            onMouseEnter={(e) => { if (!isHighlighted) e.currentTarget.style.backgroundColor = c.surface; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = isHighlighted ? colors.primary + "14" : "transparent"; }}
                                        >
                                            {selectable && (
                                                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                                    <Checkbox
                                                        checked={selectedIds?.has(id) ?? false}
                                                        onChange={(checked) => {
                                                            if (!onSelectionChange) return;
                                                            const next = new Set(selectedIds);
                                                            if (checked) next.add(id);
                                                            else next.delete(id);
                                                            onSelectionChange(next);
                                                        }}
                                                    />
                                                </td>
                                            )}
                                            {columns.map((col) => (
                                                <td key={col.key} className="px-4 py-3 align-middle text-sm">{col.render(row)}</td>
                                            ))}
                                            {renderActions && (
                                                <td className="px-4 py-3 align-middle" onClick={(e) => e.stopPropagation()}>{renderActions(row)}</td>
                                            )}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 py-2.5" style={{ borderTop: `1px solid ${c.border}` }}>
                        <p className="text-xs tabular-nums" style={{ color: c.textMuted }}>
                            Showing {rangeStart}-{rangeEnd} of {filtered.length}
                        </p>
                        {totalPages > 1 && (
                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    disabled={page === 1}
                                    onClick={() => setPage(page - 1)}
                                    className="rounded-full p-1.5 disabled:opacity-40"
                                    style={{ border: `1px solid ${c.border}`, color: c.textMuted }}
                                    aria-label="Previous page"
                                >
                                    <ChevronLeft size={14} />
                                </button>
                                <span className="px-2 text-xs font-medium tabular-nums" style={{ color: c.textPrimary }}>
                                    {page} / {totalPages}
                                </span>
                                <button
                                    type="button"
                                    disabled={page === totalPages}
                                    onClick={() => setPage(page + 1)}
                                    className="rounded-full p-1.5 disabled:opacity-40"
                                    style={{ border: `1px solid ${c.border}`, color: c.textMuted }}
                                    aria-label="Next page"
                                >
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
