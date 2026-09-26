"use client";

import { useState } from "react";
import useSWR from "swr";
import { ArrowRight, Paperclip2 as IconPaperclip, Send1 as IconSend } from "@tailgrids/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { ApiErrorState } from "@/components/ApiErrorState";
import { Chip, BATCH_CHANGE_STATUS_TONE } from "@/components/ui/Chip";
import { Select, Textarea } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface BatchOption {
    id: string;
    name: string;
    subject: string;
    grade: string;
}

interface ChangeRequest {
    id: string;
    currentBatchName: string;
    targetBatchName: string;
    reason: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    reviewNote: string | null;
    attachmentUrl: string | null;
    createdAt: string;
}

export function BatchChangeTab() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const notifications = useNotifications();

    const { data: optionsData, isLoading: optionsLoading, error: optionsError } = useSWR(token ? ["/student/batch-change/options", token] : null, swrFetcher);
    const { data: reqData, isLoading: reqLoading, mutate: mutateReqs, error: reqError } = useSWR(token ? ["/student/batch-change", token] : null, swrFetcher);

    const myBatches: BatchOption[] = optionsData?.myBatches || [];
    const allBatches: BatchOption[] = optionsData?.allBatches || [];
    const requests: ChangeRequest[] = reqData?.requests || [];
    const hasPending = requests.some((r) => r.status === "PENDING");

    const [currentBatchId, setCurrentBatchId] = useState<string | null>(null);
    const [targetBatchId, setTargetBatchId] = useState<string | null>(null);
    const [reason, setReason] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const currentOptions = myBatches.map((b) => ({ value: b.id, label: `${b.name} (${b.subject} · ${b.grade})` }));
    const targetOptions = allBatches
        .filter((b) => b.id !== currentBatchId)
        .map((b) => ({ value: b.id, label: `${b.name} (${b.subject} · ${b.grade})` }));

    const submit = async () => {
        if (!currentBatchId || !targetBatchId || !reason.trim()) {
            notifications.show({ title: "Missing info", message: "Select both batches and give a reason.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            let attachmentPath: string | null = null;
            if (file) {
                const urlData = await apiFetch("/student/batch-change/upload-url", token, {
                    method: "POST",
                    body: JSON.stringify({ fileName: file.name }),
                });
                if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
                const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
                if (!uploadRes.ok) throw new Error("Failed to upload attachment");
                attachmentPath = urlData.path;
            }
            const res = await apiFetch("/student/batch-change", token, {
                method: "POST",
                body: JSON.stringify({ currentBatchId, targetBatchId, reason: reason.trim(), attachmentPath }),
            });
            if (!res.success) throw new Error(res.error || "Failed to submit request");
            notifications.show({ title: "Request submitted", message: "Admin will review your batch change request.", color: "teal" });
            setCurrentBatchId(null);
            setTargetBatchId(null);
            setReason("");
            setFile(null);
            mutateReqs();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="w-full max-w-2xl mx-auto flex flex-col gap-6">
            {optionsError ? (
                <ApiErrorState />
            ) : optionsLoading ? (
                <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
            ) : myBatches.length === 0 ? (
                <EmptyState icon={<ArrowRight size={26} />} title="No batch to change" description="You need to be enrolled in a batch before requesting a change." />
            ) : hasPending ? (
                <div className="rounded-2xl border border-amber-500 bg-[#11224E]/[0.04] dark:bg-amber-500/[0.06] p-4">
                    <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">You already have a pending request</p>
                    <p className="text-xs text-amber-500 dark:text-amber-400 mt-1">Wait for admin to decide before submitting a new one.</p>
                </div>
            ) : (
                <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col gap-3">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">Request a batch change</p>
                    <Select label="Current batch" placeholder="Select your batch" data={currentOptions} value={currentBatchId} onChange={setCurrentBatchId} required />
                    <Select label="Target batch" placeholder="Select the batch you want to move to" data={targetOptions} value={targetBatchId} onChange={setTargetBatchId} required disabled={!currentBatchId} />
                    <Textarea label="Reason" minRows={3} value={reason} onChange={setReason} placeholder="Why do you want to change batches?" />
                    <div>
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Supporting document (optional)</label>
                        <input
                            type="file"
                            onChange={(e) => setFile(e.target.files?.[0] || null)}
                            className="block text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-300"
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button size="sm" loading={submitting} onClick={submit} leftSection={<IconSend size={13} />}>Submit Request</Button>
                    </div>
                </div>
            )}

            <div>
                <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Your requests</p>
                {reqError ? (
                    <ApiErrorState onRetry={() => mutateReqs()} />
                ) : reqLoading ? (
                    <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                ) : requests.length === 0 ? (
                    <EmptyState icon={<ArrowRight size={26} />} title="No requests yet" description="Batch change requests you submit will appear here." />
                ) : (
                    <div className="flex flex-col gap-2.5">
                        {requests.map((r) => (
                            <div key={r.id} className="rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                                        {r.currentBatchName} <ArrowRight size={14} className="text-slate-400" /> {r.targetBatchName}
                                    </div>
                                    <Chip tone={BATCH_CHANGE_STATUS_TONE[r.status]}>{r.status}</Chip>
                                </div>
                                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{r.reason}</p>
                                {r.attachmentUrl && (
                                    <a href={r.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold mt-2 text-[#11224E] dark:text-[#F87B1B]">
                                        <IconPaperclip size={13} /> Attachment
                                    </a>
                                )}
                                {r.reviewNote && (
                                    <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">Admin note: {r.reviewNote}</p>
                                )}
                                <p className="text-[11px] text-slate-400 mt-2">{new Date(r.createdAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
