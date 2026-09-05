"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Table, TextInput, Pagination, Group, Stack, Paper, Text, Checkbox, useMantineColorScheme } from "@mantine/core";
import { IconSearch, IconInbox } from "@tabler/icons-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { colors } from "@/theme/tokens";

export interface ManagementTableColumn<T> {
    key: string;
    label: string;
    render: (row: T) => ReactNode;
}

/**
 * Generic search + paginated table for admin management pages (students,
 * teachers, parents, bundles) — columns and row actions are fully
 * caller-supplied so this stays reusable across different data shapes.
 * Restyled from a bare Mantine table into a bordered card with a tinted
 * header row and row-count context — one change here reaches every admin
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
    // Opt-in row-selection mode (checkboxes) — used by the Broadcasts recipient
    // picker. Omitted by every other caller, which renders exactly as before.
    selectable?: boolean;
    selectedIds?: Set<string>;
    onSelectionChange?: (ids: Set<string>) => void;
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

    return (
        <Stack gap="md">
            <Group justify="space-between" wrap="wrap">
                <TextInput
                    placeholder={searchPlaceholder}
                    leftSection={<IconSearch size={16} />}
                    value={search}
                    onChange={(e) => {
                        setSearch(e.currentTarget.value);
                        setPage(1);
                    }}
                    maw={320}
                    style={{ flex: 1 }}
                />
                <Text size="sm" c="dimmed" fw={500}>
                    {filtered.length} {filtered.length === 1 ? "result" : "results"}
                </Text>
            </Group>

            {filtered.length === 0 ? (
                <EmptyState icon={<IconInbox size={32} />} title={emptyMessage} />
            ) : (
                <>
                    <Paper
                        radius="lg"
                        style={{ border: `1px solid ${c.border}`, overflow: "hidden" }}
                    >
                        <Table.ScrollContainer minWidth={600}>
                            <Table verticalSpacing="md" horizontalSpacing="lg" highlightOnHover>
                                <Table.Thead
                                    style={{
                                        backgroundColor: c.surface,
                                        borderBottom: `1px solid ${c.border}`,
                                    }}
                                >
                                    <Table.Tr>
                                        {selectable && (
                                            <Table.Th style={{ width: 40 }}>
                                                <Checkbox
                                                    aria-label="Select all filtered rows"
                                                    checked={filtered.length > 0 && filtered.every((r) => selectedIds?.has(getId(r)))}
                                                    indeterminate={filtered.some((r) => selectedIds?.has(getId(r))) && !filtered.every((r) => selectedIds?.has(getId(r)))}
                                                    onChange={(e) => {
                                                        if (!onSelectionChange) return;
                                                        const next = new Set(selectedIds);
                                                        if (e.currentTarget.checked) {
                                                            filtered.forEach((r) => next.add(getId(r)));
                                                        } else {
                                                            filtered.forEach((r) => next.delete(getId(r)));
                                                        }
                                                        onSelectionChange(next);
                                                    }}
                                                />
                                            </Table.Th>
                                        )}
                                        {columns.map((col) => (
                                            <Table.Th
                                                key={col.key}
                                                style={{
                                                    color: c.textMuted,
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    textTransform: "uppercase",
                                                    letterSpacing: "0.04em",
                                                }}
                                            >
                                                {col.label}
                                            </Table.Th>
                                        ))}
                                        {renderActions && <Table.Th />}
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {pageRows.map((row) => {
                                        const id = getId(row);
                                        return (
                                        <Table.Tr
                                            key={id}
                                            onClick={onRowClick ? () => onRowClick(row) : undefined}
                                            style={onRowClick ? { cursor: "pointer" } : undefined}
                                        >
                                            {selectable && (
                                                <Table.Td onClick={(e) => e.stopPropagation()}>
                                                    <Checkbox
                                                        aria-label={`Select row ${id}`}
                                                        checked={selectedIds?.has(id) ?? false}
                                                        onChange={(e) => {
                                                            if (!onSelectionChange) return;
                                                            const next = new Set(selectedIds);
                                                            if (e.currentTarget.checked) next.add(id);
                                                            else next.delete(id);
                                                            onSelectionChange(next);
                                                        }}
                                                    />
                                                </Table.Td>
                                            )}
                                            {columns.map((col) => (
                                                <Table.Td key={col.key}>{col.render(row)}</Table.Td>
                                            ))}
                                            {renderActions && (
                                                <Table.Td onClick={(e) => e.stopPropagation()}>{renderActions(row)}</Table.Td>
                                            )}
                                        </Table.Tr>
                                        );
                                    })}
                                </Table.Tbody>
                            </Table>
                        </Table.ScrollContainer>
                    </Paper>

                    {totalPages > 1 && (
                        <Group justify="center">
                            <Pagination
                                total={totalPages}
                                value={page}
                                onChange={setPage}
                                color="ocean"
                            />
                        </Group>
                    )}
                </>
            )}
        </Stack>
    );
}
