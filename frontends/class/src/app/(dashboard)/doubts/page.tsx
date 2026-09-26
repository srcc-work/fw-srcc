"use client";

import { useState } from "react";
import useSWR from "swr";
import { Paperclip2 as IconPaperclip, Send1 as IconSend } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { Modal } from "@/components/ui/Modal";
import { Select, TextInput, Textarea, SegmentedControl } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Chip, DOUBT_STATUS_TONE } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";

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

const FILTERS = [
    { label: "All", value: "ALL" },
    { label: "Open", value: "OPEN" },
    { label: "Answered", value: "ANSWERED" },
    { label: "Resolved", value: "RESOLVED" },
];

const fmtWhen = (iso: string) =>
    new Date(iso).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** One doubt as a ledger entry: question line, meta, then the teacher's reply
 * set off underneath - a thread, not a card. */
function DoubtEntry({ d }: { d: Doubt }) {
    return (
        <li id={`doubt-${d.id}`} className="px-5 py-5">
            <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-[#11224E] dark:text-white">{d.question}</p>
                <Chip tone={DOUBT_STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Chip>
            </div>
            <p className="mt-1 text-xs text-slate-500">
                {[d.subject, d.batchName, fmtWhen(d.createdAt)].join(" · ")}
            </p>
            {d.description && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{d.description}</p>}
            {d.attachmentUrl && (
                <a href={d.attachmentUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                    <IconPaperclip size={14} /> View attachment
                </a>
            )}
            {d.answer ? (
                <div className="mt-4 rounded-lg bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
                    <p className="text-xs font-semibold text-slate-500">
                        {d.teacherName ? `${d.teacherName} replied` : "Teacher replied"}
                        {d.answeredAt ? ` · ${fmtWhen(d.answeredAt)}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{d.answer}</p>
                    {d.answerAttachmentUrl && (
                        <a href={d.answerAttachmentUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                            <IconPaperclip size={14} /> View attachment
                        </a>
                    )}
                </div>
            ) : (
                <p className="mt-4 text-xs text-slate-400">Waiting for a teacher to pick this up.</p>
            )}
        </li>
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

    useHighlightFromQuery("doubt");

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
            setAskOpen(false);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    const [askOpen, setAskOpen] = useState(false);
    const [filter, setFilter] = useState("ALL");
    const visible = doubts.filter((d) =>
        filter === "ALL" ? true : filter === "OPEN" ? d.status === "NEW" || d.status === "IN_PROGRESS" : d.status === filter,
    );

    return (
        <PageShell>
            <div className="mx-auto w-full max-w-4xl p-4 sm:p-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <SegmentedControl value={filter} onChange={setFilter} data={FILTERS} />
                    <Button onClick={() => setAskOpen(true)} leftSection={<IconSend size={15} />}>
                        Ask a doubt
                    </Button>
                </div>

                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-12">
                        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E]" />
                    </div>
                ) : visible.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 py-14 text-center text-sm text-slate-500 dark:border-slate-700">
                        {doubts.length === 0 ? "No doubts asked yet." : "No doubts in this view."}
                    </p>
                ) : (
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {visible.map((d) => (
                            <DoubtEntry key={d.id} d={d} />
                        ))}
                    </ul>
                )}
            </div>

            <Modal opened={askOpen} onClose={() => setAskOpen(false)} title="Ask a doubt" size="md">
                <div className="flex flex-col gap-4">
                    <Select
                        label="Subject / Batch"
                        placeholder="Which subject is this about?"
                        data={batchOptions.map((b) => ({ value: b.id, label: `${b.subject} - ${b.name}` }))}
                        value={batchId}
                        onChange={setBatchId}
                        required
                    />
                    <TextInput label="Your question" placeholder="What's the doubt?" value={question} onChange={setQuestion} required />
                    <Textarea
                        label="More details (optional)"
                        placeholder="Add any extra context - where you got stuck, what you tried, etc."
                        minRows={4}
                        value={description}
                        onChange={setDescription}
                    />
                    <div>
                        <label className="mb-1 inline-block text-sm font-medium text-slate-700 dark:text-slate-300">Attachment (optional)</label>
                        <input
                            type="file"
                            onChange={(e) => setFile(e.target.files?.[0] || null)}
                            className="block text-sm text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 dark:file:bg-slate-800 dark:file:text-slate-300"
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button loading={submitting} onClick={handleSubmit} leftSection={<IconSend size={15} />}>
                            Submit doubt
                        </Button>
                    </div>
                </div>
            </Modal>
        </PageShell>
    );
}
