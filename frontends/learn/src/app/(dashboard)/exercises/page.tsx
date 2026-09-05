"use client";

import React, { useMemo, useState } from "react";
import { useStudent, ExamItem } from "@/modules/student/StudentContext";
import { useRouter } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { useMantineColorScheme, TextInput, SegmentedControl, Progress, Text, Title, Paper, Group } from "@mantine/core";
import { colors } from "@/theme/tokens";
import { IconClipboardList, IconSearch, IconCalendarClock } from "@tabler/icons-react";
import { StudentExerciseCard } from "./components/StudentExerciseCard";
import { PageShell } from "@/components/PageShell";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";

export default function Page() {
    const { exams } = useStudent();
    const router = useRouter();

    const handleTakeExam = (id: string) => router.push(`/take-exam/${id}`);
    const handleViewResult = (id: string) => router.push(`/take-exam/${id}?review=1`);

    return (
        <Exercises
            exams={exams}
            onTakeExam={handleTakeExam}
            onViewResult={handleViewResult}
        />
    );
}

function Exercises({
    exams,
    onTakeExam,
    onViewResult,
}: {
    exams: ExamItem[];
    onTakeExam: (id: string) => void;
    onViewResult: (subId: string) => void;
}) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;
    useHighlightFromQuery("exam");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "COMPLETED" | "MISSED">("ALL");

    const completedCount = exams.filter((e) => e.status === "COMPLETED").length;
    const completionPct = exams.length > 0 ? Math.round((completedCount / exams.length) * 100) : 0;

    const nextDeadline = useMemo(() => {
        return exams
            .filter((e) => e.status === "AVAILABLE" && e.endTime)
            .sort((a, b) => new Date(a.endTime!).getTime() - new Date(b.endTime!).getTime())[0];
    }, [exams]);

    const daysUntil = (iso: string) => {
        const diffMs = new Date(iso).getTime() - Date.now();
        return Math.max(0, Math.ceil(diffMs / 86400000));
    };

    const filtered = exams.filter((e) => {
        if (search && !e.title.toLowerCase().includes(search.toLowerCase())) return false;
        if (statusFilter === "PENDING") return e.status === "AVAILABLE";
        if (statusFilter === "COMPLETED") return e.status === "COMPLETED";
        if (statusFilter === "MISSED") return e.status === "MISSED";
        return true;
    });

    return (
        <PageTransition>
            <PageShell
                title="Exercises"
                icon={<IconClipboardList size={20} />}
                actions={
                    <TextInput
                        placeholder="Search exercises..."
                        leftSection={<IconSearch size={14} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        w={220}
                    />
                }
            >
                <div className="p-6 h-full space-y-6">

                    {exams.length > 0 && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <Paper withBorder p="lg" radius="lg" className="lg:col-span-1">
                                <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb={6}>
                                    Completion Progress
                                </Text>
                                <Title order={2} mb="xs">{completionPct}%</Title>
                                <Progress value={completionPct} color="ocean" size="sm" radius="xl" />
                            </Paper>

                            <Paper
                                p="lg"
                                radius="lg"
                                className="lg:col-span-2"
                                style={{ background: `linear-gradient(120deg, ${colors.primary} 0%, ${colors.secondary} 100%)` }}
                            >
                                {nextDeadline ? (
                                    <Group gap="md" wrap="nowrap">
                                        <IconCalendarClock size={28} color="white" style={{ flexShrink: 0 }} />
                                        <div>
                                            <Text size="xs" c="white" opacity={0.85} fw={700} tt="uppercase">Next Deadline</Text>
                                            <Text size="sm" c="white" fw={600}>
                                                {nextDeadline.title} is due in {daysUntil(nextDeadline.endTime!)} day{daysUntil(nextDeadline.endTime!) === 1 ? "" : "s"}.
                                            </Text>
                                        </div>
                                    </Group>
                                ) : (
                                    <Group gap="md" wrap="nowrap">
                                        <IconCalendarClock size={28} color="white" style={{ flexShrink: 0 }} />
                                        <Text size="sm" c="white" fw={600}>No upcoming deadlines right now.</Text>
                                    </Group>
                                )}
                            </Paper>
                        </div>
                    )}

                    <SegmentedControl
                        value={statusFilter}
                        onChange={(v) => setStatusFilter(v as any)}
                        data={[
                            { label: "All", value: "ALL" },
                            { label: "Pending", value: "PENDING" },
                            { label: "Completed", value: "COMPLETED" },
                            { label: "Missed", value: "MISSED" },
                        ]}
                        color="ocean"
                    />

                    <div
                        style={{
                            display: "grid",
                            gap: 24,
                            gridTemplateColumns:
                                "repeat(auto-fill, minmax(320px, 1fr))",
                        }}
                    >
                        {filtered.map((exam) => (
                            <div id={`exam-${exam.id}`} key={exam.id}>
                                <StudentExerciseCard
                                    exam={exam}
                                    onTakeExam={onTakeExam}
                                    onViewResult={onViewResult}
                                />
                            </div>
                        ))}
                        {filtered.length === 0 && (
                            <div
                                style={{
                                    gridColumn: "1 / -1",
                                    padding: "80px 0",
                                    textAlign: "center",
                                    border: `1px dashed ${tColors.border}`,
                                    borderRadius: 24,
                                    backgroundColor: tColors.surfaceCard,
                                }}
                            >
                                <div
                                    style={{
                                        width: 64,
                                        height: 64,
                                        borderRadius: 9999,
                                        backgroundColor: tColors.surface,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        margin: "0 auto 16px",
                                    }}
                                >
                                    <IconClipboardList
                                        size={32}
                                        color={tColors.textMuted}
                                    />
                                </div>
                                <p
                                    style={{
                                        color: tColors.textPrimary,
                                        fontWeight: 700,
                                        fontSize: 18,
                                        marginBottom: 4,
                                    }}
                                >
                                    {exams.length === 0 ? "No active exercises" : "No exercises match this filter"}
                                </p>
                                <p
                                    style={{
                                        color: tColors.textMuted,
                                        fontSize: 14,
                                    }}
                                >
                                    {exams.length === 0 ? "Your teachers will assign tests here." : "Try a different tab or search term."}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </PageShell>
        </PageTransition>
    );
}
