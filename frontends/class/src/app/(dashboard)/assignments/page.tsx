"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Pencil1 as IconAssignment, Paperclip2 as IconPaperclip, Send1 as IconSend, CheckCircle1 as CheckCircle } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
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
            <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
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
        return <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">Deadline passed - no submission received.</p>;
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

function AssignmentCard({ hw, token, onSubmitted }: { hw: Homework; token: string; onSubmitted: () => void }) {
    return (
        <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{hw.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{hw.classTitle}</p>
                </div>
                {hw.ownSubmission ? (
                    <Chip tone="success">Submitted</Chip>
                ) : hw.isPastDue ? (
                    <Chip tone="danger">Overdue</Chip>
                ) : (
                    <Chip tone="warning">Pending</Chip>
                )}
            </div>
            {hw.description && <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{hw.description}</p>}
            {hw.fileUrl && (
                <a href={hw.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold mt-2 text-[#11224E] dark:text-sky-400">
                    <IconPaperclip size={14} /> Assignment brief
                </a>
            )}
            <p className="text-xs text-slate-500 mt-2">Due {new Date(hw.dueAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <SubmitRow hw={hw} token={token} onSubmitted={onSubmitted} />
            </div>
        </div>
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

    return (
        <PageShell>
            <div className="p-6 w-full flex flex-col gap-6">
                {homework.length > 0 && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <StatCard label="Pending" value={pending.length} icon={<IconAssignment size={20} />} />
                        <StatCard label="Submitted" value={submitted.length} icon={<CheckCircle size={20} />} />
                        <StatCard label="Overdue" value={overdue.length} icon={<IconAssignment size={20} />} />
                        <StatCard label="Total" value={homework.length} icon={<IconAssignment size={20} />} />
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-8 flex flex-col gap-4">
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
                                <span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                            </div>
                        ) : visible.length === 0 ? (
                            <EmptyState icon={<IconAssignment size={26} />} title="Nothing here" description="No assignments in this view." />
                        ) : (
                            <div className="flex flex-col gap-2.5">
                                {visible.map((hw) => <AssignmentCard key={hw.id} hw={hw} token={token} onSubmitted={() => mutate()} />)}
                            </div>
                        )}
                    </div>

                    {byClass.length > 0 && (
                        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                            <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Submission progress by class</p>
                            <div className="flex flex-col gap-3">
                                {byClass.map((c) => (
                                    <div key={c.classTitle}>
                                        <div className="flex items-center justify-between text-xs mb-1">
                                            <span className="text-slate-700 dark:text-slate-300 font-medium truncate">{c.classTitle}</span>
                                            <span className="text-slate-500 shrink-0 ml-2">{c.submitted}/{c.total}</span>
                                        </div>
                                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                            <div className="h-full bg-[#F87B1B]" style={{ width: `${(c.submitted / c.total) * 100}%` }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </PageShell>
    );
}
