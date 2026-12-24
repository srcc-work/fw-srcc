"use client";

import { useScreen } from "@/hooks/useScreen";
import { Paged } from "@/components/ui/Pager";
import React, { useMemo, useState } from "react";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { Plus, FileText, Search1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { resolveChartColor } from "@/lib/chartColors";
import { colors, radii } from "@/theme/tokens";
import { EmptyState } from "@/components/ui/EmptyState";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";

const ACCENT_COLORS = ["ocean", "cyan"] as const;
function accentForCategory(category: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < category.length; i++) hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

import { ExerciseCard } from "./components/ExerciseCard";
import { CreateExerciseModal } from "./components/CreateExerciseModal";
import { AssignmentCard } from "./components/AssignmentCard";
import { GradeSubmissionsModal } from "./components/GradeSubmissionsModal";
import { Tabs } from "@/components/ui/FormFields";

const swrFetcher = async ([url, token]: [string, string]) => {
    const res = await apiFetch(url, token);
    if (!res.success) throw new Error(res.error || "Failed to fetch");
    return res;
};

import { PageShell } from "@/components/PageShell";

export default function Page() {
    const { session } = useTeacher();
    const router = useRouter();
    const notifications = useNotifications();

    const [modalOpen, setModalOpen] = useScreen("new-test", false);
    const [createData, setCreateData] = useState({
        title: "",
        description: "",
        batchId: "",
        category: "General",
        durationMinutes: 60,
        maxScore: 100,
        startTime: "",
        endTime: "",
    });
    const [questions, setQuestions] = useState([
        { qId: 1, text: "", type: "mcq", options: ["", "", "", ""], correctAnswer: "" },
    ]);
    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState("tests");
    const [gradingHomeworkId, setGradingHomeworkId] = useScreen<string | null>("grade", null, (id) => id);
    useHighlightFromQuery("exam");

    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;

    const {
        data: examsData,
        error: examsError,
        mutate: mutateExams,
    } = useSWR(
        session ? ["/teacher/exams", session.access_token] : null,
        swrFetcher,
    );
    const { data: batchesData } = useSWR(
        session ? ["/teacher/batches", session.access_token] : null,
        swrFetcher,
    );
    const {
        data: homeworkData,
        error: homeworkError,
        mutate: mutateHomework,
    } = useSWR(
        session ? ["/teacher/assignments", session.access_token] : null,
        swrFetcher,
    );

    const loading = !examsData && !examsError;
    const homeworkLoading = !homeworkData && !homeworkError;
    const exams = examsData?.exams || [];
    const assignments = homeworkData?.homework || [];
    const teacherBatches = batchesData?.batches || [];

    const batchStudentCounts = useMemo(() => {
        const map: Record<string, number> = {};
        (teacherBatches as any[]).forEach((b: any) => {
            map[b.id] = b.studentCount || 0;
        });
        return map;
    }, [teacherBatches]);

    const searchedExams = useMemo(
        () =>
            (exams as any[]).filter((e: any) =>
                e.title?.toLowerCase().includes(search.toLowerCase()),
            ),
        [exams, search],
    );

    if (!session) return null;

    // Same 3-step signed-URL flow as AgendaModal's class-notes upload
    // (`components/AgendaModal.tsx`'s handleUpload) - get a signed PUT URL,
    // upload the file directly to storage, then use the returned publicUrl
    // as the question's imageUrl (exam-service signs it back to a real
    // fetchable URL whenever the exam is actually served to a client).
    const handleUploadQuestionImage = async (file: File): Promise<string> => {
        if (!session) throw new Error("Not signed in");
        const urlData = await apiFetch("/teacher/exams/upload-image-url", session.access_token, {
            method: "POST",
            body: JSON.stringify({ fileName: file.name }),
        });
        if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");

        const uploadRes = await fetch(urlData.signedUrl, { method: "PUT", body: file });
        if (!uploadRes.ok) throw new Error("Failed to upload image");

        return urlData.publicUrl;
    };

    const handleCreate = async () => {
        if (!createData.title || createData.title.trim().length < 2) {
            notifications.show({
                title: "Validation",
                message: "Title must be at least 2 characters.",
                color: "gray",
            });
            return;
        }
        if (!createData.batchId) {
            notifications.show({
                title: "Validation",
                message: "Please select a batch.",
                color: "gray",
            });
            return;
        }
        for (const q of questions as any[]) {
            const hasText = q.text && q.text.trim().length > 0;
            const hasImage = !!q.imageUrl;
            if (!hasText && !hasImage) {
                notifications.show({
                    title: "Validation",
                    message: "Each question needs either text or an image.",
                    color: "gray",
                });
                return;
            }
            const type = q.type || "mcq";
            if (type === "short_answer") {
                continue; // free text, graded manually - no options/correctAnswer to check
            }
            if (type === "fill_blank") {
                if (!q.correctAnswer || !q.correctAnswer.trim()) {
                    notifications.show({
                        title: "Validation",
                        message: "Each fill-in-the-blank question needs an accepted answer.",
                        color: "gray",
                    });
                    return;
                }
                continue;
            }
            if (!q.correctAnswer || !q.options.includes(q.correctAnswer)) {
                notifications.show({
                    title: "Validation",
                    message: "Each question needs a matching correct answer.",
                    color: "gray",
                });
                return;
            }
            if (q.options.some((o: string) => !o)) {
                notifications.show({
                    title: "Validation",
                    message: "All options must be filled.",
                    color: "gray",
                });
                return;
            }
        }
        setSaving(true);
        try {
            const payload: any = {
                ...createData,
                questions,
                maxScore: Number(createData.maxScore),
                durationMinutes: Number(createData.durationMinutes),
            };
            if (!payload.startTime) delete payload.startTime;
            if (!payload.endTime) delete payload.endTime;
            if (!payload.description) delete payload.description;
            const res = await apiFetch(
                "/teacher/exams/create",
                session.access_token,
                { method: "POST", body: JSON.stringify(payload) },
            );
            if (res.success) {
                setModalOpen(false);
                mutateExams();
                notifications.show({
                    title: "Created",
                    message: "Exercise saved as draft.",
                    color: "teal",
                });
                // Reset form
                setCreateData({
                    title: "",
                    description: "",
                    batchId: "",
                    category: "General",
                    durationMinutes: 60,
                    maxScore: 100,
                    startTime: "",
                    endTime: "",
                });
                setQuestions([
                    {
                        qId: 1,
                        text: "",
                        type: "mcq",
                        options: ["", "", "", ""],
                        correctAnswer: "",
                    },
                ]);
            } else
                notifications.show({
                    title: "Error",
                    message: res.error || "Failed to create exercise",
                    color: "red",
                });
        } catch (err: any) {
            notifications.show({
                title: "Error",
                message: err.message,
                color: "red",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        const res = await apiFetch(
            `/teacher/exams/${id}`,
            session.access_token,
            { method: "DELETE" },
        );
        if (res.success) {
            mutateExams();
            notifications.show({
                title: "Deleted",
                message: "Exercise deleted.",
                color: "teal",
            });
        } else
            notifications.show({
                title: "Error",
                message: "Failed to delete",
                color: "red",
            });
    };

    const allCategories = Array.from(
        new Set(exams.map((e: any) => e.category || "General")),
    ) as string[];
    const categories = (
        categoryFilter ? allCategories.filter((c) => c === categoryFilter) : allCategories
    ) as string[];

    const spinner = (
        <div className="flex justify-center py-20">
            <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
        </div>
    );

    return (
        <PageShell
            title="Assessments"
            icon={<FileText size={20} />}
            actions={
                activeTab === "tests" ? (
                    <Button leftSection={<Plus size={16} />} onClick={() => setModalOpen(true)}>
                        Create exercise
                    </Button>
                ) : undefined
            }
        >
            <div className="w-full p-4 sm:p-6 max-w-[1280px] mx-auto">
                <Tabs
                    value={activeTab}
                    onChange={setActiveTab}
                    items={[
                        { value: "tests", label: "Tests" },
                        { value: "assignments", label: "Assignments" },
                    ]}
                    className="mb-6"
                />

                {activeTab === "tests" && (
                    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                        <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-1.5">
                            {[null, ...allCategories].map((c) => (
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={categoryFilter === c}
                                    key={c ?? "all"}
                                    onClick={() => setCategoryFilter(c)}
                                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                        categoryFilter === c
                                            ? "border-[#11224E] bg-[#11224E] text-white"
                                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                    }`}
                                >
                                    {c ?? "All"}
                                </button>
                            ))}
                        </div>
                        <div className="w-full sm:w-64">
                            <TextInput placeholder="Search exercises" leftSection={<Search1 size={16} />} value={search} onChange={setSearch} />
                        </div>
                    </div>
                )}

                {activeTab === "tests" &&
                    (loading ? (
                        spinner
                    ) : categories.length === 0 ? (
                        <EmptyState
                            icon={<FileText size={48} />}
                            title="No exercises found"
                            description="Create your first test or assignment for one of your batches."
                            action={<Button onClick={() => setModalOpen(true)}>Create first exercise</Button>}
                        />
                    ) : (
                        <div className="flex flex-col gap-8">
                            {(categories as string[]).map((category: string) => {
                                const categoryExams = (searchedExams as any[]).filter((e: any) => (e.category || "General") === category);
                                if (categoryExams.length === 0) return null;
                                return (
                                    <section key={category} aria-label={category}>
                                        <h2 className="pb-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
                                            {category} <span className="ml-1 tabular-nums text-slate-400">{categoryExams.length}</span>
                                        </h2>
                                        <Paged rows={categoryExams} size={10}>{(categoryExams) => (
                                        <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                                            {categoryExams.map((exam: any) => (
                                                <ExerciseCard
                                                    key={exam.id}
                                                    exam={exam}
                                                    batchStudentCount={exam.batchId ? batchStudentCounts[exam.batchId] : undefined}
                                                    onNavigate={router.push}
                                                    onDelete={handleDelete}
                                                />
                                            ))}
                                        </ul>
                                        )}</Paged>
                                    </section>
                                );
                            })}
                        </div>
                    ))}

                {activeTab === "assignments" &&
                    (homeworkLoading ? (
                        spinner
                    ) : assignments.length === 0 ? (
                        <EmptyState
                            icon={<FileText size={48} />}
                            title="No assignments yet"
                            description="Assign homework to a class from the Schedule page's class action menu - it will show up here to grade."
                        />
                    ) : (
                        <Paged rows={assignments} size={10}>{(assignments) => (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                            {assignments.map((hw: any) => (
                                <AssignmentCard key={hw.id} homework={hw} onOpen={setGradingHomeworkId} />
                            ))}
                        </ul>
                        )}</Paged>
                    ))}

                <CreateExerciseModal
                    opened={modalOpen}
                    onClose={() => setModalOpen(false)}
                    createData={createData}
                    setCreateData={setCreateData}
                    questions={questions}
                    setQuestions={setQuestions}
                    teacherBatches={teacherBatches}
                    saving={saving}
                    onSave={handleCreate}
                    onUploadQuestionImage={handleUploadQuestionImage}
                />
            </div>

            {gradingHomeworkId && (
                <GradeSubmissionsModal
                    homeworkId={gradingHomeworkId}
                    token={session.access_token}
                    onClose={() => setGradingHomeworkId(null)}
                    onGraded={() => mutateHomework()}
                />
            )}
        </PageShell>
    );
}
