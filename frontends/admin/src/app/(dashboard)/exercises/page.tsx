"use client";

import { useState } from "react";
import useSWR from "swr";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { FileTextMultiple, BarChart2 } from "@/lib/navIcons";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useNotifications } from "@/lib/toast";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { TestSeriesKpis } from "./components/TestSeriesKpis";
import { BatchPerformanceChart } from "./components/BatchPerformanceChart";
import { TestLedgerTable } from "./components/TestLedgerTable";
import type { AdminExam } from "./types";

const swrFetcher = async ([url, token]: [string, string]) => {
    const res = await apiFetch(url, token);
    if (!res.success) throw new Error(res.error || "Failed to fetch exams");
    return res;
};

export default function AdminExercisesPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";

    const { data, isLoading, error, mutate } = useSWR<{ success: boolean; exams: AdminExam[] }>(
        token ? ["/teacher/exams", token] : null,
        swrFetcher,
    );

    const exams = data?.exams || [];

    const notifications = useNotifications();
    const [deleteTarget, setDeleteTarget] = useState<AdminExam | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            await apiFetch(`/teacher/exams/${deleteTarget.id}`, token, { method: "DELETE" });
            notifications.show({ title: "Deleted", message: `"${deleteTarget.title}" removed.`, color: "teal" });
            mutate();
            setDeleteTarget(null);
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message || "Failed to delete test.", color: "red" });
        } finally {
            setDeleting(false);
        }
    };

    // Authoring lives in the teach portal - admin is oversight/delete only.
    const handleEdit = (exam: AdminExam) => {
        notifications.show({ title: "Edit in Teach", message: `"${exam.title}" is edited from the Teach portal - admin has oversight/delete only.`, color: "gray" });
    };
    return (
        <div className="w-full">
            <div className="p-6 max-w-[1280px] w-full mx-auto flex flex-col gap-6">
                <div className="flex items-start justify-between gap-4">
                    <p className="text-sm" style={{ color: colors.textMuted }}>
                        Institutional test governance across every batch and subject - real-time submission and score
                        telemetry pulled from exam-service, not a simulated feed.
                    </p>
                    <Button variant="outline" leftSection={<BarChart2 size={16} />} onClick={() => mutate()} className="shrink-0">
                        Refresh
                    </Button>
                </div>

                {isLoading ? (
                    <div className="flex items-center justify-center" style={{ minHeight: 300 }}>
                        <div className="w-8 h-8 rounded-full border-2 border-slate-200 animate-spin dark:border-slate-700" style={{ borderTopColor: colors.primary }} />
                    </div>
                ) : error ? (
                    <EmptyState
                        icon={<FileTextMultiple size={32} />}
                        title="Couldn't load test series"
                        description={error.message || "Something went wrong reaching exam-service. Try again."}
                        action={<Button variant="outline" color="red" onClick={() => mutate()}>Retry</Button>}
                    />
                ) : exams.length === 0 ? (
                    <EmptyState
                        icon={<FileTextMultiple size={32} />}
                        title="No tests found"
                        description="Teachers create tests from the Teach portal - they'll appear here for oversight once scheduled."
                    />
                ) : (
                    <>
                        <TestSeriesKpis exams={exams} />

                        <div className="grid grid-cols-1 gap-6 items-start xl:grid-cols-[minmax(0,1fr)_340px]">
                            <TestLedgerTable exams={exams} onEdit={handleEdit} onDelete={setDeleteTarget} />
                            <aside className="rounded-2xl border p-5" style={{ borderColor: colors.border }}>
                                <div className="flex items-center gap-2 mb-1">
                                    <BarChart2 size={16} color={colors.primary} />
                                    <h2 className="text-sm font-bold" style={{ color: colors.textPrimary }}>Batch performance</h2>
                                </div>
                                <p className="text-xs mb-4" style={{ color: colors.textMuted }}>
                                    Average graded score by batch, across all subjects.
                                </p>
                                <BatchPerformanceChart exams={exams} />
                            </aside>
                        </div>
                    </>
                )}
            </div>
            <ConfirmModal
                opened={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                loading={deleting}
                danger
                title="Delete this test?"
                message={deleteTarget ? `"${deleteTarget.title}" and its submissions will be removed. This cannot be undone.` : ""}
                confirmLabel="Delete"
            />
        </div>
    );
}
