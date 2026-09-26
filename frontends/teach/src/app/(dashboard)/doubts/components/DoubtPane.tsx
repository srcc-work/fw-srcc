"use client";
import { useState } from "react";
import { Paperclip2, Send1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Select, Textarea } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { DOUBT_STATUSES, type Doubt, type DoubtStatus } from "./types";

interface DoubtPaneProps {
    doubt: Doubt;
    token: string;
    onUpdated: () => void;
}

/** Reading + reply pane. Remount per doubt (key) so form state never leaks
 * between selections. */
export function DoubtPane({ doubt, token, onUpdated }: DoubtPaneProps) {
    const notifications = useNotifications();
    const [answer, setAnswer] = useState(doubt.answer || "");
    const [status, setStatus] = useState<DoubtStatus>(doubt.status);
    const [saving, setSaving] = useState(false);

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
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <article className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <header className="px-6 pt-6 pb-5 border-b border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                    {doubt.subject} · {doubt.batchName}
                </p>
                <h2 className="mt-2 text-xl font-bold text-[#11224E] dark:text-white break-words">{doubt.question}</h2>
                <p className="mt-2 text-xs text-slate-500">
                    Asked by <span className="font-semibold text-slate-700 dark:text-slate-300">{doubt.studentName}</span> on{" "}
                    {new Date(doubt.createdAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
            </header>

            <div className="px-6 py-5 space-y-4">
                {doubt.description && <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">{doubt.description}</p>}
                {doubt.attachmentUrl && (
                    <a
                        href={doubt.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11224E] dark:text-slate-200 underline underline-offset-4 hover:text-[#F87B1B]"
                    >
                        <Paperclip2 size={14} /> Student attachment
                    </a>
                )}
            </div>

            <div className="px-6 pb-6 pt-5 space-y-4 border-t border-slate-200 dark:border-slate-800">
                <Textarea label="Your answer" placeholder="Write an explanation for the student" minRows={6} value={answer} onChange={setAnswer} />
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="w-full sm:w-56">
                        <Select
                            label="Status"
                            value={status}
                            onChange={(v) => setStatus((v as DoubtStatus) || doubt.status)}
                            data={DOUBT_STATUSES.map((c) => ({ value: c.status, label: c.label }))}
                        />
                    </div>
                    <Button loading={saving} onClick={handleSave} leftSection={<Send1 size={15} />}>
                        Save reply
                    </Button>
                </div>
            </div>
        </article>
    );
}
