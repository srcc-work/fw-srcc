"use client";

import { Paged } from "@/components/ui/Pager";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { Pencil1 as IconAssignment, Paperclip2 as IconPaperclip, Send1 as IconSend, CheckCircle1 as CheckCircle } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatLine } from "@/components/ui/StatLine";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Homework {
    id: string;
    classId: string;
    classTitle: string;
    title: string;
    description: string | null;
    fileName: string | null;
    fileUrl: string | null;
    dueAt: string;
    isPastDue: boolean;
    ownSubmission: { id: string; fileName: string; fileUrl: string | null; submittedAt: string } | null;
}

function SubmitRow({ hw, token, onSubmitted }: { hw: Homework; token: string; onSubmitted: () => void }) {
    const notifications = useNotifications();
    const [file, setFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const submit = async () => {
        if (!file) {
            notifications.show({ title: "Choose a file", message: "Attach your submission first.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            const urlData = await apiFetch(`/student/homework/${hw.id}/upload-url`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload file");
            const res = await apiFetch(`/student/homework/${hw.id}/submit`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name, filePath: urlData.path, fileType: file.type }),
            });
            if (!res.success) throw new Error(res.error || "Failed to submit");
            notifications.show({ title: "Submitted", message: `"${hw.title}" submitted.`, color: "teal" });
            setFile(null);
            onSubmitted();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    if (hw.ownSubmission) {
        return (
            <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle size={16} />
                Submitted {new Date(hw.ownSubmission.submittedAt).toLocaleDateString([], { day: "2-digit", month: "short" })}
                {hw.ownSubmission.fileUrl && (
                    <a href={hw.ownSubmission.fileUrl} target="_blank" rel="noreferrer" className="font-semibold underline">
                        view file
                    </a>
                )}
            </div>
        );
    }
    if (hw.isPastDue) {
        return <p className="text-sm text-red-600 dark:text-red-400 font-medium">Deadline passed - no submission received.</p>;
    }
    return (
        <div className="flex flex-wrap items-center gap-2.5">
            <input
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block text-sm text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-300"
            />
            <Button size="sm" loading={submitting} onClick={submit} leftSection={<IconSend size={13} />}>
                Submit
            </Button>
        </div>
    );
}

/** One assignment as a worklist row: due-date rail, title block, state text;
 * the submit control sits underneath only while it can still be used. */
function AssignmentRow({ hw, token, onSubmitted }: { hw: Homework; token: string; onSubmitted: () => void }) {
    const due = new Date(hw.dueAt);
    const state = hw.ownSubmission
        ? { label: "Submitted", cls: "text-[#11224E] dark:text-white" }
        : hw.isPastDue
          ? { label: "Overdue", cls: "text-red-600" }
          : { label: "Pending", cls: "text-amber-600" };
    return (
        <li id={`assignment-${hw.id}`} className="grid gap-x-5 gap-y-3 px-5 py-4 sm:grid-cols-[4.5rem_1fr]">
            <div className="flex items-baseline gap-2 sm:block">
                <p className="text-2xl font-bold leading-none tabular-nums text-[#11224E] dark:text-white">{due.getDate()}</p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:mt-1">
                    {due.toLocaleDateString([], { month: "short" })}
                </p>
            </div>
            <div className="min-w-0">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{hw.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                            {hw.classTitle} · due {due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                    </div>
                    <span className={`shrink-0 text-xs font-semibold ${state.cls}`}>{state.label}</span>
                </div>
                {hw.description && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{hw.description}</p>}
                {hw.fileUrl && (
                    <a href={hw.fileUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                        <IconPaperclip size={14} /> Assignment brief
                    </a>
                )}
                <div className="mt-3">
                    <SubmitRow hw={hw} token={token} onSubmitted={onSubmitted} />
                </div>
            </div>
        </li>
    );
}

export default function AssignmentsPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/assignments", token] : null, swrFetcher);
    const homework: Homework[] = data?.homework || [];
    const [tab, setTab] = useState("pending");

    const { pending, submitted, overdue } = useMemo(() => ({
        pending: homework.filter((h) => !h.ownSubmission),
        submitted: homework.filter((h) => !!h.ownSubmission),
        overdue: homework.filter((h) => !h.ownSubmission && h.isPastDue),
    }), [homework]);

    const byClass = useMemo(() => {
        const map = new Map<string, { total: number; submitted: number }>();
        for (const hw of homework) {
            const cur = map.get(hw.classTitle) || { total: 0, submitted: 0 };
            cur.total += 1;
            if (hw.ownSubmission) cur.submitted += 1;
            map.set(hw.classTitle, cur);
        }
        return Array.from(map.entries()).map(([classTitle, v]) => ({ classTitle, ...v }));
    }, [homework]);

    const visible = tab === "pending" ? pending : tab === "submitted" ? submitted : homework;
    const ordered = [...visible].sort((x, y) => new Date(x.dueAt).getTime() - new Date(y.dueAt).getTime());

    return (
        <PageShell>
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 p-4 sm:p-6">
                {homework.length > 0 && (
                    <StatLine items={[{ label: "Pending", value: pending.length }, { label: "Submitted", value: submitted.length }, { label: "Overdue", value: overdue.length }, { label: "Total", value: homework.length }]} />
                )}

                <Tabs
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: "pending", label: `Pending (${pending.length})` },
                        { value: "submitted", label: `Submitted (${submitted.length})` },
                        { value: "all", label: "All" },
                    ]}
                />

                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8">
                        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                    </div>
                ) : ordered.length === 0 ? (
                    <EmptyState icon={<IconAssignment size={26} />} title="Nothing here" description="No assignments in this view." />
                ) : (
                    <Paged rows={ordered} size={10}>{(ordered) => (
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {ordered.map((hw) => (
                            <AssignmentRow key={hw.id} hw={hw} token={token} onSubmitted={() => mutate()} />
                        ))}
                    </ul>
                    )}</Paged>
                )}

                {byClass.length > 0 && (
                    <section>
                        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Progress by class</h2>
                        <Paged rows={byClass} size={10}>{(byClass) => (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {byClass.map((c) => (
                                <li key={c.classTitle} className="grid grid-cols-[1fr_8rem_3rem] items-center gap-4 px-5 py-3">
                                    <span className="truncate text-sm text-slate-800 dark:text-slate-200">{c.classTitle}</span>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                        <div className="h-full rounded-full bg-[#F87B1B]" style={{ width: `${(c.submitted / c.total) * 100}%` }} />
                                    </div>
                                    <span className="text-right text-xs tabular-nums text-slate-500">{c.submitted}/{c.total}</span>
                                </li>
                            ))}
                        </ul>
                        )}</Paged>
                    </section>
                )}
            </div>
        </PageShell>
    );
}
