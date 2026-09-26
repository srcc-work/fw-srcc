"use client";
import { useCallback, useState } from "react";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

// Direct browser-to-storage upload of a transfer-proof screenshot/receipt via
// the signed-URL endpoint (never a server-proxied or raw-URL upload). Shared
// by the payslip pay flow and the legacy payment-settle modal so both handle
// upload failure/reset identically.
export function useProofUpload(token: string, uploadUrlEndpoint: string) {
    const notifications = useNotifications();
    const [path, setPath] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);

    const upload = useCallback(async (file: File | null) => {
        if (!file) return;
        setUploading(true);
        try {
            const urlData = await apiFetch(uploadUrlEndpoint, token, { method: "POST", body: JSON.stringify({ fileName: file.name }) });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload proof");
            setPath(urlData.path);
            setFileName(file.name);
        } catch (err: any) {
            setPath(null);
            setFileName(null);
            notifications.show({ color: "red", message: err.message || "Failed to upload proof." });
        } finally {
            setUploading(false);
        }
    }, [token, uploadUrlEndpoint, notifications]);

    const reset = useCallback(() => { setPath(null); setFileName(null); }, []);

    return { path, fileName, uploading, upload, reset };
}
