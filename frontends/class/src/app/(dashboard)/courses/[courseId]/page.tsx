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
                        <h1 className="text-base font-semibold text-slate-900 dark:text-white truncate">{course?.title || "Course"}</h1>
                    </div>
                }
            />
            <div className="p-6 w-full">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-16"><span className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2">
                            <EpisodePlayer episode={activeEpisode} />
                            {course?.description && (
                                <p className="text-sm text-slate-600 dark:text-slate-400 mt-4">{course.description}</p>
                            )}
                        </div>
                        <div>
                            <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Course content</p>
                            <ModuleList
                                modules={modules}
                                activeEpisodeId={activeEpisodeId}
                                onSelect={(_moduleId, episodeId) => setActiveEpisodeId(episodeId)}
                            />
                        </div>
                    </div>
                )}
            </div>
        </PageShell>
    );
}
