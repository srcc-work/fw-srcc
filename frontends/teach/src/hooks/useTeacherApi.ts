"use client";
import { useCallback, useState } from "react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";
import { useTeacher } from "@/modules/teacher/TeacherContext";

const fetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function useTeacherData<T = any>(path: string | null) {
    const token = useTeacher().session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(token && path ? [path, token] : null, fetcher, { keepPreviousData: true });
    return { data: data as T | undefined, isLoading: isLoading || !token, mutate };
}

/** Runs a write, shows its result, and returns the response (null on failure). */
export function useTeacherAction() {
    const token = useTeacher().session?.access_token || "";
    const notifications = useNotifications();
    const [busy, setBusy] = useState(false);
    const run = useCallback(async (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, success?: string) => {
        setBusy(true);
        try {
            const res = await apiFetch(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });
            if (!res.success) throw new Error(res.error || "Something went wrong.");
            if (success) notifications.show({ color: "teal", message: success });
            return res;
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Something went wrong." });
            return null;
        } finally { setBusy(false); }
    }, [token, notifications]);
    return { run, busy };
}
