"use client";

import { useCallback, useState } from "react";
import { useStudent } from "@/modules/student/StudentContext";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

/** Runs a write, shows its result, and says whether it worked. */
export function useStudentAction() {
    const token = useStudent().session?.access_token || "";
    const notifications = useNotifications();
    const [busy, setBusy] = useState(false);
    const run = useCallback(async (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body: unknown, success: string) => {
        setBusy(true);
        try {
            const res = await apiFetch(path, token, { method, body: body === undefined ? undefined : JSON.stringify(body) });
            if (!res.success) throw new Error(res.error || "Something went wrong.");
            notifications.show({ color: "teal", message: success });
            return true;
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Something went wrong." });
            return false;
        } finally { setBusy(false); }
    }, [token, notifications]);
    return { run, busy };
}
