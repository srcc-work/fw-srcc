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
 * Restyled from a bare Mantine table into a bordered card with a tinted
 * header row and row-count context - one change here reaches every admin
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
}) {
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const filtered = useMemo(() => {
        if (!search.trim()) return rows;
        const q = search.toLowerCase();
        return rows.filter((r) => getSearchText(r).toLowerCase().includes(q));
    }, [rows, search, getSearchText]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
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
    const someSelected = !allSelected && filtered.some((r) => selectedIds?.has(getId(r)));

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="relative flex-1" style={{ maxWidth: 320 }}>
                    <Search1 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: c.textMuted }} />
                    <input
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                        placeholder={searchPlaceholder}
                        className="w-full rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:ring-2"
                        style={{ backgroundColor: c.surface, border: `1px solid ${c.border}`, color: c.textPrimary }}
                    />
                </div>
                <p className="text-sm font-medium" style={{ color: c.textMuted }}>
                    {filtered.length} {filtered.length === 1 ? "result" : "results"}
                </p>
            </div>

            {filtered.length === 0 ? (
                <EmptyState icon={<Folder1 size={32} />} title={emptyMessage} />
            ) : (
                <>
                    <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${c.border}` }}>
                        <div className="overflow-x-auto" style={{ minWidth: 600 }}>
                            <table className="w-full text-left border-collapse">
                                <thead style={{ backgroundColor: c.surface, borderBottom: `1px solid ${c.border}` }}>
                                    <tr>
                                        {selectable && (
                                            <th className="w-10 px-4 py-3">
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
                                            <th
                                                key={col.key}
                                                className="px-4 py-3 text-xs font-bold uppercase tracking-wide"
                                                style={{ color: c.textMuted }}
                                            >
                                                {col.label}
                                            </th>
                                        ))}
                                        {renderActions && <th className="px-4 py-3" />}
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageRows.map((row) => {
                                        const id = getId(row);
                                        const isHighlighted = id === highlightId;
                                        return (
                                            <tr
                                                key={id}
                                                id={`row-${id}`}
                                                onClick={onRowClick ? () => onRowClick(row) : undefined}
                                                className={onRowClick ? "cursor-pointer" : ""}
                                                style={{ borderTop: `1px solid ${c.border}`, backgroundColor: isHighlighted ? colors.primary + "14" : "transparent", transition: "background-color 0.3s" }}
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
                                                    <td key={col.key} className="px-4 py-3 align-middle">{col.render(row)}</td>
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
                    </div>

                    {totalPages > 1 && (
                        <div className="flex items-center justify-center gap-1.5">
                            <button
                                type="button"
                                disabled={page === 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="rounded-lg p-2 disabled:opacity-40"
                                style={{ border: `1px solid ${c.border}`, color: c.textMuted }}
                                aria-label="Previous page"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    onClick={() => setPage(p)}
                                    className="text-sm font-medium rounded-lg w-8 h-8"
                                    style={{
                                        backgroundColor: p === page ? colors.primary : "transparent",
                                        color: p === page ? "#FFFFFF" : c.textMuted,
                                    }}
                                >
                                    {p}
                                </button>
                            ))}
                            <button
                                type="button"
                                disabled={page === totalPages}
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                className="rounded-lg p-2 disabled:opacity-40"
                                style={{ border: `1px solid ${c.border}`, color: c.textMuted }}
                                aria-label="Next page"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
