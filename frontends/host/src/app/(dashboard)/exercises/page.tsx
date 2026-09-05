"use client";

import React, { useMemo, useState } from "react";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { useRouter } from "next/navigation";
import { Box, Button, Group, Stack, Text, Skeleton, Badge, Pill, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconPlus, IconFileText, IconSearch } from "@tabler/icons-react";
import { useMantineColorScheme } from "@mantine/core";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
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

const swrFetcher = async ([url, token]: [string, string]) => {
    const res = await apiFetch(url, token);
    if (!res.success) throw new Error(res.error || "Failed to fetch");
    return res;
};

import { PageShell } from "@/components/PageShell";

export default function Page() {
    const { session } = useTeacher();
    const router = useRouter();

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

    const loading = !examsData && !examsError;
    const exams = examsData?.exams || [];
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
    // (`components/AgendaModal.tsx`'s handleUpload) — get a signed PUT URL,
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
                color: "yellow",
            });
            return;
        }
        if (!createData.batchId) {
            notifications.show({
                title: "Validation",
                message: "Please select a batch.",
                color: "yellow",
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
                    color: "yellow",
                });
                return;
            }
            const type = q.type || "mcq";
            if (type === "short_answer") {
                continue; // free text, graded manually — no options/correctAnswer to check
            }
            if (type === "fill_blank") {
                if (!q.correctAnswer || !q.correctAnswer.trim()) {
                    notifications.show({
                        title: "Validation",
                        message: "Each fill-in-the-blank question needs an accepted answer.",
                        color: "yellow",
                    });
                    return;
                }
                continue;
            }
            if (!q.correctAnswer || !q.options.includes(q.correctAnswer)) {
                notifications.show({
                    title: "Validation",
                    message: "Each question needs a matching correct answer.",
                    color: "yellow",
                });
                return;
            }
            if (q.options.some((o: string) => !o)) {
                notifications.show({
                    title: "Validation",
                    message: "All options must be filled.",
                    color: "yellow",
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
                    color: "green",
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
                color: "green",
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
            title="Exercises & Tests"
            icon={<IconFileText size={20} />}
            actions={
                <Group gap="sm">
                    <TextInput
                        placeholder="Search exercises..."
                        leftSection={<IconSearch size={16} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        w={220}
                    />
                    <Button
                        leftSection={<IconPlus size={16} />}
                        onClick={() => setModalOpen(true)}
                        color="ocean"
                        radius={radii.md}
                        h={40}
                    >
                        Create Exercise
                    </Button>
                </Group>
            }
        >
            <div className="w-full p-6">
                <Text c="dimmed" size="sm" mb="md">
                    Manage and track your curriculum&apos;s quiz library.
                </Text>

                {allCategories.length > 0 && (
                    <Group gap="xs" mb="lg">
                        <Pill
                            onClick={() => setCategoryFilter(null)}
                            style={{ cursor: "pointer" }}
                            size="md"
                            bg={!categoryFilter ? "var(--mantine-primary-color-filled)" : undefined}
                            c={!categoryFilter ? "white" : undefined}
                        >
                            All
                        </Pill>
                        {allCategories.map((c) => (
                            <Pill
                                key={c}
                                onClick={() => setCategoryFilter(c)}
                                style={{ cursor: "pointer" }}
                                size="md"
                                bg={
                                    categoryFilter === c
                                        ? `var(--mantine-color-${accentForCategory(c)}-6)`
                                        : undefined
                                }
                                c={categoryFilter === c ? "white" : undefined}
                            >
                                {c}
                            </Pill>
                        ))}
                    </Group>
                )}

                {loading ? (
                    <div
                        style={{
                            display: "grid",
                            gap: 24,
                            gridTemplateColumns:
                                "repeat(auto-fill, minmax(320px,1fr))",
                        }}
                    >
                        {[1, 2, 3].map((i) => (
                            <Skeleton key={i} height={280} radius={20} />
                        ))}
                    </div>
                ) : categories.length === 0 ? (
                    <EmptyState
                        icon={<IconFileText size={48} />}
                        title="No exercises found"
                        description="Create your first test or assignment for one of your batches."
                        action={
                            <Button
                                onClick={() => setModalOpen(true)}
                                color="ocean"
                            >
                                Create First Exercise
                            </Button>
                        }
                    />
                ) : (
                    <Stack gap={40}>
                        {(categories as string[]).map((category: string) => {
                            const categoryExams = (searchedExams as any[]).filter(
                                (e: any) =>
                                    (e.category || "General") === category,
                            );
                            if (categoryExams.length === 0) return null;
                            const accent = accentForCategory(category);
                            return (
                                <div key={category}>
                                    <Group gap={10} mb={24} align="center">
                                        <div
                                            style={{
                                                width: 4,
                                                height: 22,
                                                borderRadius: 2,
                                                background: `var(--mantine-color-${accent}-6)`,
                                            }}
                                        />
                                        <Text
                                            fw={700}
                                            size="xl"
                                            style={{
                                                color: tColors.textPrimary,
                                            }}
                                        >
                                            {category}
                                        </Text>
                                        <Badge variant="light" color={accent} size="sm" radius="xl">
                                            {categoryExams.length} {categoryExams.length === 1 ? "Module" : "Modules"}
                                        </Badge>
                                        <div
                                            style={{
                                                flex: 1,
                                                height: 1,
                                                background: tColors.border,
                                            }}
                                        />
                                    </Group>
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
                    </Stack>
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
        </PageShell>
    );
}
