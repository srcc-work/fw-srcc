"use client";

import { useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import {
    OpenBook, ChevronLeft, Plus, Trash1, Play, FolderPlus, Send1, ClockThree,
} from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Chip, COURSE_STATUS_TONE } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { EpisodeUploadModal } from "./EpisodeUploadModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Episode {
    id: string;
    title: string;
    description: string | null;
    videoUrl: string | null;
    durationSeconds: number | null;
}
interface ModuleWithEpisodes {
    id: string;
    title: string;
    episodes: Episode[];
}
interface CourseDetail {
    id: string;
    title: string;
    description: string | null;
    status: string;
    batchId: string;
}

function formatDuration(sec: number | null) {
    if (!sec) return null;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
}

export function CourseBuilder({ courseId, token }: { courseId: string; token: string }) {
    const notifications = useNotifications();
    const router = useRouter();
    const { data, isLoading, error, mutate } = useSWR(token ? [`/courses/${courseId}`, token] : null, swrFetcher);

    const [newModuleTitle, setNewModuleTitle] = useState("");
    const [addingModule, setAddingModule] = useState(false);
    const [deleteModuleId, setDeleteModuleId] = useState<string | null>(null);
    const [deleteEpisodeId, setDeleteEpisodeId] = useState<string | null>(null);
    const [uploadModuleId, setUploadModuleId] = useState<string | null>(null);
    const [confirmDeleteCourse, setConfirmDeleteCourse] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    if (isLoading) {
        return (
            <PageShell title="Course" icon={<OpenBook size={20} />}>
                <div className="flex justify-center py-24">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                </div>
            </PageShell>
        );
    }

    if (error || !data?.success) {
        return (
            <PageShell title="Course" icon={<OpenBook size={20} />}>
                <div className="flex flex-col items-center justify-center py-24 text-center px-6">
                    <p className="text-sm text-slate-500 mb-4">{data?.error || "Couldn't load this course."}</p>
                    <Button size="sm" variant="light" leftSection={<ChevronLeft size={15} />} onClick={() => router.push("/courses")}>
                        Back to courses
                    </Button>
                </div>
            </PageShell>
        );
    }

    const course: CourseDetail = data.course;
    const modules: ModuleWithEpisodes[] = data.modules || [];

    const handleAddModule = async () => {
        if (!newModuleTitle.trim()) return;
        setAddingModule(true);
        try {
            const res = await apiFetch(`/courses/${courseId}/modules`, token, {
                method: "POST",
                body: JSON.stringify({ title: newModuleTitle.trim() }),
            });
            if (!res.success) throw new Error(res.error || "Failed to add module");
            setNewModuleTitle("");
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setAddingModule(false);
        }
    };

    const handleDeleteModule = async () => {
        if (!deleteModuleId) return;
        try {
            await apiFetch(`/course-modules/${deleteModuleId}`, token, { method: "DELETE" });
            setDeleteModuleId(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: "Could not delete module.", color: "red" });
        }
    };

    const handleDeleteEpisode = async () => {
        if (!deleteEpisodeId) return;
        try {
            await apiFetch(`/course-episodes/${deleteEpisodeId}`, token, { method: "DELETE" });
            setDeleteEpisodeId(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: "Could not delete episode.", color: "red" });
        }
    };

    const handleDeleteCourse = async () => {
        try {
            await apiFetch(`/courses/${courseId}`, token, { method: "DELETE" });
            router.push("/courses");
        } catch (err: any) {
            notifications.show({ title: "Failed", message: "Could not delete course.", color: "red" });
        }
    };

    const handleSubmitForReview = async () => {
        setSubmitting(true);
        try {
            const res = await apiFetch(`/courses/${courseId}/submit-review`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error || "Failed to submit");
            notifications.show({ title: "Submitted", message: "Sent to admin for review.", color: "teal" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    const canSubmit = (course.status === "DRAFT" || course.status === "REJECTED") && modules.some((m) => m.episodes.length > 0);

    return (
        <PageShell
            title={
                <div className="flex items-center gap-2.5">
                    <button onClick={() => router.push("/courses")} aria-label="Back to courses" className="text-slate-400 hover:text-slate-600">
                        <ChevronLeft size={18} />
                    </button>
                    <span>{course.title}</span>
                    <Chip tone={COURSE_STATUS_TONE[course.status] ?? "neutral"}>{course.status.replace("_", " ")}</Chip>
                </div>
            }
            icon={<OpenBook size={20} />}
            actions={
                <div className="flex items-center gap-2">
                    <Button size="sm" variant="light" color="red" leftSection={<Trash1 size={14} />} onClick={() => setConfirmDeleteCourse(true)}>
                        Delete
                    </Button>
                    {canSubmit && (
                        <Button size="sm" leftSection={<Send1 size={14} />} loading={submitting} onClick={handleSubmitForReview}>
                            Submit for review
                        </Button>
                    )}
                </div>
            }
        >
            <div className="flex-1 overflow-auto p-6 flex flex-col gap-5 max-w-3xl">
                {course.description && <p className="text-sm text-slate-500">{course.description}</p>}
                {!canSubmit && (course.status === "DRAFT" || course.status === "REJECTED") && (
                    <p className="text-xs text-slate-400">Add at least one episode to a module before submitting for review.</p>
                )}
                {course.status === "PENDING_REVIEW" && (
                    <p className="text-xs text-amber-600">Waiting on admin review - you can still add content, it will re-trigger review if the course was already published.</p>
                )}

                <div className="flex items-end gap-2">
                    <TextInput
                        label="Add a module"
                        placeholder="e.g. Chapter 1 - Fundamentals"
                        value={newModuleTitle}
                        onChange={setNewModuleTitle}
                        className="flex-1"
                    />
                    <Button leftSection={<FolderPlus size={15} />} loading={addingModule} onClick={handleAddModule} disabled={!newModuleTitle.trim()}>
                        Add
                    </Button>
                </div>

                {modules.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 py-10 text-center">
                        <p className="text-sm text-slate-400">No modules yet - add one above to start uploading episodes.</p>
                    </div>
                ) : (
                    <div className="flex flex-col gap-4">
                        {modules.map((m) => (
                            <div key={m.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                                <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-slate-800/60">
                                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.title}</p>
                                    <div className="flex items-center gap-1.5">
                                        <Button size="xs" variant="light" leftSection={<Plus size={13} />} onClick={() => setUploadModuleId(m.id)}>
                                            Episode
                                        </Button>
                                        <button
                                            onClick={() => setDeleteModuleId(m.id)}
                                            className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-600 hover:text-white"
                                            aria-label="Delete module"
                                        >
                                            <Trash1 size={14} />
                                        </button>
                                    </div>
                                </div>
                                {m.episodes.length === 0 ? (
                                    <p className="text-xs text-slate-400 px-4 py-3">No episodes in this module yet.</p>
                                ) : (
                                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {m.episodes.map((e) => (
                                            <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                                                <Play size={15} className="text-slate-400 shrink-0" />
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-medium truncate text-slate-800 dark:text-slate-200">{e.title}</p>
                                                    {e.description && <p className="text-xs text-slate-400 truncate">{e.description}</p>}
                                                </div>
                                                {e.durationSeconds ? (
                                                    <span className="inline-flex items-center gap-1 text-xs text-slate-400 shrink-0">
                                                        <ClockThree size={12} /> {formatDuration(e.durationSeconds)}
                                                    </span>
                                                ) : null}
                                                <button
                                                    onClick={() => setDeleteEpisodeId(e.id)}
                                                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-600 hover:text-white shrink-0"
                                                    aria-label="Delete episode"
                                                >
                                                    <Trash1 size={13} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <EpisodeUploadModal
                opened={!!uploadModuleId}
                onClose={() => setUploadModuleId(null)}
                token={token}
                moduleId={uploadModuleId}
                onUploaded={mutate}
            />
            <ConfirmModal
                opened={!!deleteModuleId}
                onClose={() => setDeleteModuleId(null)}
                title="Delete module?"
                message="This deletes the module and every episode inside it. This can't be undone."
                onConfirm={handleDeleteModule}
            />
            <ConfirmModal
                opened={!!deleteEpisodeId}
                onClose={() => setDeleteEpisodeId(null)}
                title="Delete episode?"
                message="This can't be undone."
                onConfirm={handleDeleteEpisode}
            />
            <ConfirmModal
                opened={confirmDeleteCourse}
                onClose={() => setConfirmDeleteCourse(false)}
                title="Delete course?"
                message="This deletes the entire course, all modules, and all episodes. This can't be undone."
                onConfirm={handleDeleteCourse}
            />
        </PageShell>
    );
}
