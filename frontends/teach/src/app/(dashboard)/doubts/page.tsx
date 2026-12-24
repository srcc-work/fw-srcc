"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { useSearchParams } from "next/navigation";
import { Comment1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { apiFetch } from "@/lib/portal";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { PageTransition } from "@/modules/teacher/components";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import { DoubtInbox } from "./components/DoubtInbox";
import { DoubtPane } from "./components/DoubtPane";
import type { Doubt, DoubtStatus } from "./components/types";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function TeacherDoubtsPage() {
    const { session } = useTeacher();
    const token = session?.access_token || "";
    const { data, isLoading, mutate } = useSWR(token ? ["/teacher/doubts", token] : null, swrFetcher);
    const doubts: Doubt[] = data?.doubts || [];
    const highlightId = useSearchParams().get("highlight");
    const [filter, setFilter] = useState<DoubtStatus | "ALL">("ALL");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    useHighlightFromQuery("doubt");

    const counts = useMemo(() => {
        const c: Record<DoubtStatus | "ALL", number> = { ALL: doubts.length, NEW: 0, IN_PROGRESS: 0, ANSWERED: 0, RESOLVED: 0 };
        for (const d of doubts) c[d.status] += 1;
        return c;
    }, [doubts]);

    // A deep-linked doubt must stay visible even under a narrower filter.
    const visible = doubts.filter((d) => filter === "ALL" || d.status === filter || d.id === highlightId);
    const active = doubts.find((d) => d.id === selectedId) ?? doubts.find((d) => d.id === highlightId) ?? visible[0] ?? null;

    return (
        <PageTransition>
            <PageShell title="Doubt Queue" icon={<Comment1 size={20} />}>
                <div className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
                    {isLoading ? (
                        <div className="flex justify-center py-24">
                            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                        </div>
                    ) : doubts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-24 text-center">
                            <Comment1 size={32} className="text-slate-300 mb-3" />
                            <p className="text-sm text-slate-500">No doubts submitted yet.</p>
                        </div>
                    ) : (
                        <div className="grid gap-6 lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start">
                            <DoubtInbox
                                doubts={visible}
                                counts={counts}
                                filter={filter}
                                onFilter={setFilter}
                                activeId={active?.id ?? null}
                                onSelect={setSelectedId}
                            />
                            {active ? (
                                <DoubtPane key={active.id} doubt={active} token={token} onUpdated={mutate} />
                            ) : (
                                <p className="py-16 text-center text-sm text-slate-500">Select a doubt to read and reply.</p>
                            )}
                        </div>
                    )}
                </div>
            </PageShell>
        </PageTransition>
    );
}
