"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { ArrowLeft } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { ApiErrorState } from "@/components/ApiErrorState";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { EpisodePlayer } from "./components/EpisodePlayer";
import { ModuleList } from "./components/ModuleList";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function CourseDetailPage() {
    const { courseId } = useParams<{ courseId: string }>();
    const router = useRouter();
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? [`/courses/${courseId}`, token] : null, swrFetcher);

    const course = data?.course;
    const modules = data?.modules || [];
    const [activeEpisodeId, setActiveEpisodeId] = useState<string | null>(null);

    const activeEpisode = useMemo(() => {
        for (const m of modules) {
            const found = m.episodes?.find((e: any) => e.id === activeEpisodeId);
            if (found) return found;
        }
        return null;
    }, [modules, activeEpisodeId]);

    return (
        <PageShell>
            <SubNavbar
                tabs={
                    <div className="flex items-center gap-3 min-w-0">
                        <button onClick={() => router.push("/courses")} className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 shrink-0">
                            <ArrowLeft size={18} />
                        </button>
                        <h1 className="text-base font-semibold text-slate-900 dark:text-white truncate">{course?.title || "Subject"}</h1>
                    </div>
                }
            />
            <div className="w-full p-4 sm:p-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-16"><span className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" /></div>
                ) : (
                    <div className="mx-auto flex max-w-[1280px] flex-col gap-8">
                        <div>
                            <EpisodePlayer episode={activeEpisode} />
                            {course?.description && (
                                <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">{course.description}</p>
                            )}
                        </div>
                        <section>
                            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Subject content</h2>
                            <ModuleList
                                modules={modules}
                                activeEpisodeId={activeEpisodeId}
                                onSelect={(_moduleId, episodeId) => setActiveEpisodeId(episodeId)}
                            />
                        </section>
                    </div>
                )}
            </div>
        </PageShell>
    );
}
