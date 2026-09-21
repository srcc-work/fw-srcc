"use client";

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

const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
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

    const [modalOpen, setModalOpen] = useState(false);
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
    const [gradingHomeworkId, setGradingHomeworkId] = useState<string | null>(null);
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

    return (
        <PageShell
            title="Assessments"
            icon={<FileText size={20} />}
            actions={
                activeTab === "tests" ? (
                    <div className="flex items-center gap-3">
                        <TextInput
                            placeholder="Search exercises..."
                            leftSection={<Search1 size={16} />}
                            value={search}
                            onChange={setSearch}
                            style={{ width: 220 }}
                        />
                        <Button
                            leftSection={<Plus size={16} />}
                            onClick={() => setModalOpen(true)}
                        >
                            Create Exercise
                        </Button>
                    </div>
                ) : undefined
            }
        >
            <div className="w-full p-6">
                <p className="text-sm mb-4" style={{ color: tColors.textMuted }}>
                    Tests, assignments, and test-series authoring in one place.
                </p>

                <Tabs
                    value={activeTab}
                    onChange={setActiveTab}
                    items={[
                        { value: "tests", label: "Tests" },
                        { value: "assignments", label: "Assignments" },
                    ]}
                    className="mb-6"
                />

                {activeTab === "tests" && allCategories.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap mb-6">
                        <button
                            type="button"
                            onClick={() => setCategoryFilter(null)}
                            className="text-sm font-medium rounded-full px-3 py-1.5"
                            style={{
                                backgroundColor: !categoryFilter ? colors.primary : "transparent",
                                color: !categoryFilter ? "#FFFFFF" : tColors.textMuted,
                                border: !categoryFilter ? "none" : `1px solid ${tColors.border}`,
                            }}
                        >
                            All
                        </button>
                        {allCategories.map((c) => (
                            <button
                                type="button"
                                key={c}
                                onClick={() => setCategoryFilter(c)}
                                className="text-sm font-medium rounded-full px-3 py-1.5"
                                style={{
                                    backgroundColor:
                                        categoryFilter === c
                                            ? resolveChartColor(`${accentForCategory(c)}.6`)
                                            : "transparent",
                                    color: categoryFilter === c ? "#FFFFFF" : tColors.textMuted,
                                    border: categoryFilter === c ? "none" : `1px solid ${tColors.border}`,
                                }}
                            >
                                {c}
                            </button>
                        ))}
                    </div>
                )}

                {activeTab === "tests" && (loading ? (
                    <div
                        style={{
                            display: "grid",
                            gap: 24,
                            gridTemplateColumns:
                                "repeat(auto-fill, minmax(320px,1fr))",
                        }}
                    >
                        {[1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="animate-pulse bg-slate-100 dark:bg-slate-800"
                                style={{ height: 280, borderRadius: 20 }}
                            />
                        ))}
                    </div>
                ) : categories.length === 0 ? (
                    <EmptyState
                        icon={<FileText size={48} />}
                        title="No exercises found"
                        description="Create your first test or assignment for one of your batches."
                        action={
                            <Button onClick={() => setModalOpen(true)}>
                                Create First Exercise
                            </Button>
                        }
                    />
                ) : (
                    <div className="flex flex-col gap-10">
                        {(categories as string[]).map((category: string) => {
                            const categoryExams = (searchedExams as any[]).filter(
                                (e: any) =>
                                    (e.category || "General") === category,
                            );
                            if (categoryExams.length === 0) return null;
                            const accent = accentForCategory(category);
                            const accentHex = resolveChartColor(`${accent}.6`);
                            return (
                                <div key={category}>
                                    <div className="flex items-center gap-2.5 mb-6">
                                        <div
                                            style={{
                                                width: 4,
                                                height: 22,
                                                borderRadius: 2,
                                                background: accentHex,
                                            }}
                                        />
                                        <span
                                            className="font-bold text-xl"
                                            style={{
                                                color: tColors.textPrimary,
                                            }}
                                        >
                                            {category}
                                        </span>
                                        <span
                                            className="text-xs font-medium rounded-full px-2.5 py-0.5"
                                            style={{ backgroundColor: accentHex, color: "#FFFFFF" }}
                                        >
                                            {categoryExams.length} {categoryExams.length === 1 ? "Module" : "Modules"}
                                        </span>
                                        <div
                                            style={{
                                                flex: 1,
                                                height: 1,
                                                background: tColors.border,
                                            }}
                                        />
                                    </div>
                                    <div
                                        style={{
                                            display: "grid",
                                            gap: 20,
                                            gridTemplateColumns:
                                                "repeat(auto-fill, minmax(300px,1fr))",
                                        }}
                                    >
                                        {categoryExams.map((exam: any) => (
                                            <div id={`exam-${exam.id}`} key={exam.id}>
                                                <ExerciseCard
                                                    exam={exam}
                                                    batchStudentCount={
                                                        exam.batchId
                                                            ? batchStudentCounts[exam.batchId]
                                                            : undefined
                                                    }
                                                    onNavigate={router.push}
                                                    onDelete={handleDelete}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ))}

                {activeTab === "assignments" && (
                    homeworkLoading ? (
                        <div
                            style={{
                                display: "grid",
                                gap: 24,
                                gridTemplateColumns: "repeat(auto-fill, minmax(320px,1fr))",
                            }}
                        >
                            {[1, 2, 3].map((i) => (
                                <div
                                    key={i}
                                    className="animate-pulse bg-slate-100 dark:bg-slate-800"
                                    style={{ height: 200, borderRadius: 20 }}
                                />
                            ))}
                        </div>
                    ) : assignments.length === 0 ? (
                        <EmptyState
                            icon={<FileText size={48} />}
                            title="No assignments yet"
                            description="Assign homework to a class from the Schedule page's class action menu - it will show up here to grade."
                        />
                    ) : (
                        <div
                            style={{
                                display: "grid",
                                gap: 20,
                                gridTemplateColumns: "repeat(auto-fill, minmax(300px,1fr))",
                            }}
                        >
                            {assignments.map((hw: any) => (
                                <AssignmentCard key={hw.id} homework={hw} onOpen={setGradingHomeworkId} />
                            ))}
                        </div>
                    )
                )}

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
