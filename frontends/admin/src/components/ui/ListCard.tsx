"use client";
// Identical in teach, class and admin: change all three.
import type { ReactNode } from "react";
import { Search1 } from "@tailgrids/icons";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { Pager } from "./Pager";
import { TextInput } from "./FormFields";
import type { PagedList } from "@/hooks/usePortalApi";

/** Frame of every server-paged list: search, filters, the rows, pages, and what to say when there are none. */
export function ListCard({ list, placeholder, filters, empty, filtered = false, bare = false, children }: {
    list: Omit<PagedList, "data" | "mutate"> & { data?: unknown; mutate: () => unknown };
    /** Hint in the search box. Leave out for lists without search. */
    placeholder?: string; filters?: ReactNode; empty: ReactNode;
    /** Some filter is on, so an empty list means "no match" and not "nothing yet". */
    filtered?: boolean;
    /** Rows bring their own cards. */
    bare?: boolean;
    children: ReactNode;
}) {
    return (
        <section className="min-w-0">
            {(placeholder || filters) && (
                <div className="mb-4 flex flex-wrap items-center gap-3">
                    {placeholder && <TextInput placeholder={placeholder} leftSection={<Search1 size={16} />} value={list.search} onChange={list.setSearch} className="w-full sm:w-72" />}
                    {filters}
                </div>
            )}
            {list.error && !list.data ? (
                <EmptyState pose="lost" title="This list could not be loaded" description={list.error.message} action={<Button onClick={() => list.mutate()}>Try again</Button>} />
            ) : list.data === undefined ? (
                <div role="status" className="flex justify-center py-20"><span className="size-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#F87B1B] dark:border-slate-700 dark:border-t-[#F87B1B]" /><span className="sr-only">Loading</span></div>
            ) : list.total === 0 ? (
                filtered || list.searching ? <EmptyState pose="search" title="Nothing matches" description="Try other words, or clear the filters." /> : empty
            ) : (
                <>
                    <div className={bare ? "" : "raise overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"}>{children}</div>
                    <Pager page={list.page} size={list.size} total={list.total} onPage={list.setPage} />
                </>
            )}
        </section>
    );
}

export const LIST = "divide-y divide-slate-100 dark:divide-slate-800";
export const ROW = "flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5";
export const MUTED = "text-sm text-slate-500 dark:text-slate-400";
