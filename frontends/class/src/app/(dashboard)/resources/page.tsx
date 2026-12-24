"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Folder1 as FolderOpen, FileText, Download1 as ArrowDownToBracket, Book4 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface ResourceNote {
    id: string;
    fileName: string;
    fileType: string | null;
    url: string;
    createdAt: string;
}

interface ResourceGroup {
    topicId: string | null;
    title: string;
    notes: ResourceNote[];
}

export default function ResourcesPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data: batchData, isLoading: batchesLoading, error: batchesError, mutate: mutateBatches } = useSWR(token ? ["/student/batches", token] : null, swrFetcher);
    const batches: any[] = batchData?.batches || [];

    const [batchId, setBatchId] = useState<string | null>(null);
    useEffect(() => {
        if (!batchId && batches.length > 0) setBatchId(batches[0].id);
    }, [batches, batchId]);

    const { data, isLoading, mutate, error } = useSWR(
        token && batchId ? [`/batches/${batchId}/resources`, token] : null,
        swrFetcher,
    );
    const groups: ResourceGroup[] = data?.groups || [];
    const totalFiles = groups.reduce((sum, g) => sum + g.notes.length, 0);

    const [topicKey, setTopicKey] = useState<string>("");
    const nonEmpty = groups.filter((g) => g.notes.length > 0);
    const keyOf = (g: ResourceGroup) => g.topicId ?? "uncategorized";
    const active = nonEmpty.find((g) => keyOf(g) === topicKey) ?? nonEmpty[0];

    return (
        <PageShell>
            <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6">
                <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                    <p className="text-sm text-slate-500">Notes and study material from your teachers, indexed by topic.</p>
                    {batches.length > 1 && (
                        <Select
                            placeholder="Select batch"
                            value={batchId}
                            onChange={(v) => {
                                setBatchId(v);
                                setTopicKey("");
                            }}
                            data={batches.map((b) => ({ value: b.id, label: b.name }))}
                            className="w-full sm:w-[220px]"
                        />
                    )}
                </div>

                {batchesLoading || !token ? (
                    <div className="flex justify-center py-8"><span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" /></div>
                ) : batchesError ? (
                    <ApiErrorState onRetry={() => mutateBatches()} />
                ) : batches.length === 0 ? (
                    <EmptyState icon={<Book4 size={26} />} title="No batches yet" description="You are not currently enrolled in any batches." />
                ) : error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8"><span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" /></div>
                ) : totalFiles === 0 ? (
                    <EmptyState icon={<FolderOpen size={26} />} title="No resources yet" description="Your teacher has not uploaded any notes for this batch yet." />
                ) : (
                    <div className="grid gap-6 md:grid-cols-[14rem_1fr] md:items-start">
                        <nav aria-label="Topics" className="md:sticky md:top-6">
                            <ul className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
                                {nonEmpty.map((g) => {
                                    const on = g === active;
                                    return (
                                        <li key={keyOf(g)} className="shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setTopicKey(keyOf(g))}
                                                aria-current={on ? "true" : undefined}
                                                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                                                    on
                                                        ? "bg-[#11224E] font-semibold text-white"
                                                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                                }`}
                                            >
                                                <span className="truncate">{g.title}</span>
                                                <span className={`text-xs tabular-nums ${on ? "text-white/70" : "text-slate-400"}`}>{g.notes.length}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </nav>

                        {active && (
                            <section>
                                <h2 className="mb-2 text-lg font-semibold text-[#11224E] dark:text-white">{active.title}</h2>
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                    {active.notes.map((note) => (
                                        <li key={note.id} className="flex items-center justify-between gap-4 px-4 py-3">
                                            <span className="flex min-w-0 items-center gap-3">
                                                <FileText size={18} className="shrink-0 text-slate-400" />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm text-slate-900 dark:text-white">{note.fileName}</span>
                                                    <span className="block text-xs text-slate-400">
                                                        {new Date(note.createdAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })}
                                                    </span>
                                                </span>
                                            </span>
                                            <a href={note.url} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                                                <ArrowDownToBracket size={14} /> Open
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                )}
            </div>
        </PageShell>
    );
}
