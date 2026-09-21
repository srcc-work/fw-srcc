"use client";

import { useState } from "react";
import useSWR from "swr";
import { QuestionMarkCircle as IconDoubt, Paperclip2 as IconPaperclip, Send1 as IconSend } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { Select, TextInput, Textarea } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Chip, DOUBT_STATUS_TONE } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Doubt {
    id: string;
    batchId: string;
    batchName: string;
    subject: string;
    question: string;
    description: string | null;
    attachmentUrl: string | null;
    status: "NEW" | "IN_PROGRESS" | "ANSWERED" | "RESOLVED";
    answer: string | null;
    answerAttachmentUrl: string | null;
    answeredAt: string | null;
    resolvedAt: string | null;
    createdAt: string;
    teacherName: string | null;
}

const STATUS_LABEL: Record<string, string> = {
    NEW: "New",
    IN_PROGRESS: "In Progress",
    ANSWERED: "Answered",
    RESOLVED: "Resolved",
};

function DoubtCard({ d }: { d: Doubt }) {
    return (
        <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="font-bold text-sm text-slate-900 dark:text-white">{d.question}</p>
                <Chip tone={DOUBT_STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Chip>
            </div>
            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap text-xs text-slate-500">
                <span>{d.subject}</span>
                <span>·</span>
                <span>{d.batchName}</span>
                <span>·</span>
                <span>{new Date(d.createdAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
            </div>
            {d.description && <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{d.description}</p>}
            {d.attachmentUrl && (
                <a href={d.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold mt-2 text-[#11224E] dark:text-sky-400">
                    <IconPaperclip size={14} /> View attachment
                </a>
            )}
            {d.answer && (
                <div className="mt-3 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-xs font-bold text-[#11224E] dark:text-sky-400">
                        {d.teacherName ? `${d.teacherName}'s answer` : "Teacher's answer"}
                    </p>
                    <p className="text-sm mt-1 text-slate-700 dark:text-slate-300">{d.answer}</p>
                    {d.answerAttachmentUrl && (
                        <a href={d.answerAttachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold mt-2 text-[#11224E] dark:text-sky-400">
                            <IconPaperclip size={14} /> View attachment
                        </a>
                    )}
                </div>
            )}
        </div>
    );
}

export default function DoubtsPage() {
    const { session } = useStudent();
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/doubts", token] : null, swrFetcher);
    const { data: batchOptionsData } = useSWR(token ? ["/student/doubts/batch-options", token] : null, swrFetcher);

    const doubts: Doubt[] = data?.doubts || [];
    const batchOptions: { id: string; name: string; subject: string }[] = batchOptionsData?.batches || [];

    const [batchId, setBatchId] = useState<string | null>(null);
    const [question, setQuestion] = useState("");
    const [description, setDescription] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async () => {
        if (!batchId || !question.trim()) {
            notifications.show({ title: "Missing info", message: "Pick a subject and describe your doubt.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            let attachmentPath: string | null = null;
            if (file) {
                const urlData = await apiFetch("/student/doubts/upload-url", token, {
                    method: "POST",
                    body: JSON.stringify({ fileName: file.name }),
                });
                if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
                const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
                if (!uploadRes.ok) throw new Error("Failed to upload attachment");
                attachmentPath = urlData.path;
            }
            const res = await apiFetch("/student/doubts", token, {
                method: "POST",
                body: JSON.stringify({ batchId, question: question.trim(), description: description.trim() || null, attachmentPath }),
            });
            if (!res.success) throw new Error(res.error || "Failed to submit doubt");
            notifications.show({ title: "Doubt submitted", message: "Your teacher has been notified.", color: "teal" });
            setBatchId(null);
            setQuestion("");
            setDescription("");
            setFile(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <PageShell>
            <div className="p-6 w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-5 rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 lg:sticky lg:top-6">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Ask a new doubt</p>
                    <div className="flex flex-col gap-3">
                        <Select
                            label="Subject / Batch"
                            placeholder="Which subject is this about?"
                            data={batchOptions.map((b) => ({ value: b.id, label: `${b.subject} - ${b.name}` }))}
                            value={batchId}
                            onChange={setBatchId}
                            required
                        />
                        <TextInput
                            label="Your question"
                            placeholder="What's the doubt?"
                            value={question}
                            onChange={setQuestion}
                            required
                        />
                        <Textarea
                            label="More details (optional)"
                            placeholder="Add any extra context - where you got stuck, what you tried, etc."
                            minRows={3}
                            value={description}
                            onChange={setDescription}
                        />
                        <div>
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 inline-block">
                                Attachment (optional)
                            </label>
                            <input
                                type="file"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                className="block text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-300"
                            />
                        </div>
                        <div className="flex justify-end">
                            <Button loading={submitting} onClick={handleSubmit} leftSection={<IconSend size={15} />}>
                                Submit Doubt
                            </Button>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-7">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Your doubts</p>
                    {error ? (
                        <ApiErrorState onRetry={() => mutate()} />
                    ) : isLoading ? (
                        <div className="flex justify-center py-8">
                            <span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                        </div>
                    ) : doubts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16 text-center">
                            <div className="w-14 h-14 rounded-full flex items-center justify-center mb-3 bg-slate-100 dark:bg-slate-800 text-slate-500">
                                <IconDoubt size={26} />
                            </div>
                            <p className="text-sm text-slate-500">No doubts asked yet - submit one above.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                            {doubts.map((d) => <DoubtCard key={d.id} d={d} />)}
                        </div>
                    )}
                </div>
            </div>
        </PageShell>
    );
}
