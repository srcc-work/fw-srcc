"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Paperclip2, Send1 } from "@tailgrids/icons";
import { Comment1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select, Textarea } from "@/components/ui/FormFields";
import { Chip } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

type Status = "NEW" | "IN_PROGRESS" | "ANSWERED" | "RESOLVED";
const COLUMNS: { status: Status; label: string }[] = [
    { status: "NEW", label: "New" },
    { status: "IN_PROGRESS", label: "In Progress" },
    { status: "ANSWERED", label: "Answered" },
    { status: "RESOLVED", label: "Resolved" },
];

const DOUBT_STATUS_TONE: Record<string, "info" | "warning" | "success" | "neutral"> = {
    NEW: "info",
    IN_PROGRESS: "warning",
    ANSWERED: "success",
    RESOLVED: "neutral",
};

interface Doubt {
    id: string;
    batchId: string;
    batchName: string;
    subject: string;
    question: string;
    description: string | null;
    attachmentUrl: string | null;
    status: Status;
    answer: string | null;
    answerAttachmentUrl: string | null;
    answeredAt: string | null;
    resolvedAt: string | null;
    createdAt: string;
    studentName: string;
}

function ResolutionModal({ doubt, token, onClose, onUpdated }: { doubt: Doubt | null; token: string; onClose: () => void; onUpdated: () => void }) {
    const notifications = useNotifications();
    const [answer, setAnswer] = useState(doubt?.answer || "");
    const [status, setStatus] = useState<Status>(doubt?.status || "IN_PROGRESS");
    const [saving, setSaving] = useState(false);

    if (!doubt) return null;

    const handleSave = async () => {
        setSaving(true);
        try {
            const body: Record<string, any> = { status };
            if (answer.trim() && answer.trim() !== (doubt.answer || "")) body.answer = answer.trim();
            const res = await apiFetch(`/teacher/doubts/${doubt.id}`, token, {
                method: "PATCH",
                body: JSON.stringify(body),
            });
            if (!res.success) throw new Error(res.error || "Failed to update doubt");
            notifications.show({ title: "Saved", message: "Doubt updated.", color: "teal" });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened={!!doubt} onClose={onClose} title={doubt.question} size="lg">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{doubt.studentName}</span>
                    <span>·</span>
                    <span>{doubt.subject}</span>
                    <span>·</span>
                    <span>{doubt.batchName}</span>
                    <span>·</span>
                    <span>{new Date(doubt.createdAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                {doubt.description && <p className="text-sm text-slate-600 dark:text-slate-400">{doubt.description}</p>}
                {doubt.attachmentUrl && (
                    <a href={doubt.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11224E] dark:text-sky-400">
                        <Paperclip2 size={14} /> View student's attachment
                    </a>
                )}

                <Textarea
                    label="Answer"
                    placeholder="Write an explanation for the student..."
                    minRows={5}
                    value={answer}
                    onChange={setAnswer}
                />

                <Select
                    label="Status"
                    value={status}
                    onChange={(v) => setStatus((v as Status) || "IN_PROGRESS")}
                    data={COLUMNS.map((c) => ({ value: c.status, label: c.label }))}
                />

                <div className="flex items-center justify-end gap-2 mt-1">
                    <Button variant="subtle" color="gray" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button loading={saving} onClick={handleSave} leftSection={<Send1 size={15} />}>
                        Save
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

export default function TeacherDoubtsPage() {
    const { session } = useTeacher();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(token ? ["/teacher/doubts", token] : null, swrFetcher);
    const doubts: Doubt[] = data?.doubts || [];
    const [active, setActive] = useState<Doubt | null>(null);

    const byStatus = useMemo(() => {
        const grouped: Record<Status, Doubt[]> = { NEW: [], IN_PROGRESS: [], ANSWERED: [], RESOLVED: [] };
        for (const d of doubts) grouped[d.status]?.push(d);
        return grouped;
    }, [doubts]);

    return (
        <PageTransition>
            <PageShell title="Doubt Queue" icon={<Comment1 size={20} />}>
                <div className="flex-1 overflow-auto p-6">
                    {isLoading ? (
                        <div className="flex justify-center py-24">
                            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                        </div>
                    ) : doubts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <Comment1 size={32} className="text-slate-300 mb-3" />
                            <p className="text-sm text-slate-500">No doubts submitted yet.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                            {COLUMNS.map((col) => (
                                <div key={col.status} className="flex flex-col gap-2.5 min-w-0">
                                    <div className="flex items-center justify-between px-1">
                                        <p className="text-sm font-bold text-slate-900 dark:text-white">{col.label}</p>
                                        <span className="text-xs font-semibold text-slate-500">{byStatus[col.status].length}</span>
                                    </div>
                                    <div className="flex flex-col gap-2.5">
                                        {byStatus[col.status].map((d) => (
                                            <button
                                                key={d.id}
                                                onClick={() => setActive(d)}
                                                className="w-full text-left rounded-2xl border p-3.5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-[#11224E]/30 dark:hover:border-sky-800 transition-colors"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-sm font-semibold truncate text-slate-900 dark:text-white">{d.question}</p>
                                                </div>
                                                <p className="text-xs text-slate-500 mt-1">{d.studentName} · {d.subject}</p>
                                                <div className="flex items-center justify-between mt-2.5">
                                                    <Chip tone={DOUBT_STATUS_TONE[d.status]}>{col.label}</Chip>
                                                    <span className="text-[10px] text-slate-400">
                                                        {new Date(d.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                                    </span>
                                                </div>
                                            </button>
                                        ))}
                                        {byStatus[col.status].length === 0 && (
                                            <div className="rounded-2xl border border-dashed p-4 text-center border-slate-200 dark:border-slate-800">
                                                <p className="text-xs text-slate-400">Nothing here</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <ResolutionModal doubt={active} token={token} onClose={() => setActive(null)} onUpdated={mutate} />
            </PageShell>
        </PageTransition>
    );
}
