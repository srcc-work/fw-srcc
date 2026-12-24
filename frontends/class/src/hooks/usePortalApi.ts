"use client";
// Identical in teach, class and admin: change all three.
import { useCallback, useEffect, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { usePortalToken } from "./usePortalToken";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function usePortalData<T = any>(path: string | null) {
    const token = usePortalToken();
    const { data, isLoading, error, mutate } = useSWR(token && path ? [path, token] : null, fetcher, { keepPreviousData: true });
    return { data: data as T | undefined, isLoading: isLoading || !token, error: error as Error | undefined, mutate };
}

/** Runs a write, says how it went, and returns the reply (null when it failed). */
export function usePortalAction() {
    const token = usePortalToken();
    const toast = useNotifications();
    const [busy, setBusy] = useState(false);
    const run = useCallback(async (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, success?: string) => {
        setBusy(true);
        try {
            const res = await apiFetch(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });
            if (success) toast.show({ color: "teal", message: success });
            return res as any;
        } catch (err: any) {
            toast.show({ color: "red", message: err.message || "Something went wrong." });
            return null;
        } finally { setBusy(false); }
    }, [token, toast]);
    return { run, busy };
}

/** A list the server cuts into pages, with search and filters. Going to page 1 when they change is built in. */
export function usePagedList<T = any>(path: string, filters: Record<string, string | null | undefined> = {}, size = 20) {
    const [search, setSearch] = useState("");
    const [query, setQuery] = useState("");
    useEffect(() => { const t = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(t); }, [search]);
    const params = new URLSearchParams(Object.entries({ ...filters, q: query }).filter((e): e is [string, string] => !!e[1]));
    const key = params.toString();
    const [at, setAt] = useState({ key, page: 1 });
    const page = at.key === key ? at.page : 1;
    params.set("page", String(page));
    params.set("size", String(size));
    const list = usePortalData<T & { total: number }>(`${path}?${params}`);
    const total = list.data?.total ?? 0;
    const last = Math.max(1, Math.ceil(total / size));
    // The last row of the last page can be deleted, here or by somebody else.
    useEffect(() => { if (list.data && page > last) setAt({ key, page: last }); }, [list.data, page, last, key]);
    return { ...list, search, setSearch, searching: !!query, total, size, page, setPage: (p: number) => setAt({ key, page: p }) };
}
export type PagedList = ReturnType<typeof usePagedList>;
