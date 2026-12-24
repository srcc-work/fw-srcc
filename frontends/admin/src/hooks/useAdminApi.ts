"use client";
import { useCallback, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { useAdmin } from "@/modules/admin/AdminContext";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

/** GET an admin endpoint. Pass null to wait. */
export function useAdminData<T = any>(path: string | null) {
    const token = useAdmin().session?.access_token || "";
    const { data, isLoading, error, mutate } = useSWR(token && path ? [path, token] : null, fetcher);
    return { data: data as T | undefined, isLoading: isLoading || !token, error, mutate };
}

/** Runs one write at a time, shows its result, and returns the response (null on failure). */
export function useAdminAction() {
    const token = useAdmin().session?.access_token || "";
    const notifications = useNotifications();
    const [busy, setBusy] = useState<string | null>(null);
    const run = useCallback(async (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, success?: string) => {
        setBusy(path);
        try {
            const res = await apiFetch(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });
            if (!res.success) throw new Error(res.error || "Something went wrong.");
            if (success) notifications.show({ color: "teal", message: success });
            return res;
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Something went wrong." });
            return null;
        } finally {
            setBusy(null);
        }
    }, [token, notifications]);
    return { run, busy };
}
