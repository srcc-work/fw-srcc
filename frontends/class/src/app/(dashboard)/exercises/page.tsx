"use client";

import React, { useMemo, useState } from "react";
import { useStudent, ExamItem } from "@/modules/student/StudentContext";
import { useRouter } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { TextInput, SegmentedControl } from "@/components/ui/FormFields";
import { colors } from "@/theme/tokens";
import { Pencil1 as IconClipboardList, Search1 as IconSearch, CalendarTime as IconCalendarClock } from "@tailgrids/icons";
import { StudentExerciseCard } from "./components/StudentExerciseCard";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import { EmptyState } from "@/components/ui/EmptyState";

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
            <PageShell>
                <SubNavbar
                    actions={
                        <TextInput
                            placeholder="Search exercises..."
                            leftSection={<IconSearch size={14} />}
                            value={search}
                            onChange={setSearch}
                            style={{ width: 220 }}
                        />
                    }
                />
                <div className="p-6 h-full space-y-6">

                    {exams.length > 0 && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                            <div className="lg:col-span-1 rounded-2xl p-5" style={{ border: `1px solid ${tColors.border}`, backgroundColor: tColors.surfaceCard }}>
                                <p className="text-xs font-bold uppercase mb-1.5" style={{ color: tColors.textMuted }}>
                                    Completion Progress
                                </p>
                                <p className="text-2xl font-bold mb-2" style={{ color: tColors.textPrimary }}>{completionPct}%</p>
                                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: tColors.surface }}>
                                    <div
                                        className="h-full rounded-full transition-[width] duration-300"
                                        style={{ width: `${completionPct}%`, backgroundColor: colors.primary }}
                                    />
                                </div>
                                <p className="text-xs mt-2" style={{ color: tColors.textMuted }}>
                                    {completedCount} of {exams.length} attempted
                                </p>
                            </div>

                            <div
                                className="lg:col-span-2 rounded-2xl p-5"
                                style={{ backgroundColor: colors.primary }}
                            >
                                {nextDeadline ? (
                                    <div className="flex items-center gap-3 flex-nowrap">
                                        <IconCalendarClock size={28} color="white" style={{ flexShrink: 0 }} />
                                        <div>
                                            <p className="text-xs font-bold uppercase text-white" style={{ opacity: 0.85 }}>Next Deadline</p>
                                            <p className="text-sm font-semibold text-white">
                                                {nextDeadline.title} is due in {daysUntil(nextDeadline.endTime!)} day{daysUntil(nextDeadline.endTime!) === 1 ? "" : "s"}.
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-3 flex-nowrap">
                                        <IconCalendarClock size={28} color="white" style={{ flexShrink: 0 }} />
                                        <p className="text-sm font-semibold text-white">No upcoming deadlines right now.</p>
                                    </div>
                                )}
                            </div>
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
                            <div style={{ gridColumn: "1 / -1" }}>
                                <EmptyState
                                    icon={<IconClipboardList size={32} />}
                                    title={exams.length === 0 ? "No active exercises" : "No exercises match this filter"}
                                    description={exams.length === 0 ? "Your teachers will assign tests here." : "Try a different tab or search term."}
                                />
                            </div>
                        )}
                    </div>
                </div>
            </PageShell>
        </PageTransition>
    );
}
