"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { UserMultiple1, Plus, UserMultiple4, BarChart2, Trash1, Reload, Hat1, Search1, DoubleArrow, Check, Close, FileText } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { TextInput, Select, Checkbox, Tabs, Textarea } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Modal } from "@/components/ui/Modal";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import useSWR from "swr";
import { useLiveRefresh } from "@/lib/live";
import useSWRInfinite from "swr/infinite";
import { Batch, Cohort } from "./types";
import { BatchCard, BatchList } from "./components/BatchCard";
import { CreateBatchModal } from "./components/CreateBatchModal";
import { EditBatchModal } from "./components/EditBatchModal";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { ScheduleDrawer } from "./components/ScheduleDrawer";
import { colors } from "@/theme/tokens";

const CHANGE_REQUEST_STATUS_TONE: Record<string, ChipTone> = {
    PENDING: "warning",
    APPROVED: "success",
    REJECTED: "danger",
};

interface BatchChangeRequest {
    id: string;
    studentId: string;
    studentName: string;
    currentBatchId: string;
    currentBatchName: string;
    targetBatchId: string;
    targetBatchName: string;
    reason: string;
    attachmentUrl: string | null;
    status: "PENDING" | "APPROVED" | "REJECTED";
    reviewNote: string | null;
    createdAt: string;
}

const BATCH_PAGE_SIZE = 20;

const swrFetcher = async ([url, token]: [string, string, number?]) => apiFetch(url, token);

function useThemeColors() {
    const { colorScheme } = useMantineColorScheme();
    return colorScheme === "dark" ? colors.dark : colors;
}

function batchSearchText(b: Batch): string {
    return `${b.name} ${b.subject} ${b.grade} ${b.teacherName || ""} ${(b.students || []).map((s) => `${s.name} ${s.email}`).join(" ")}`;
}

function BatchSearchInput({ value, onChange, placeholder = "Search by batch name, subject, grade, teacher, or student..." }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
        <TextInput
            placeholder={placeholder}
            leftSection={<Search1 size={16} />}
            value={value}
            onChange={onChange}
            style={{ width: 380, maxWidth: "100%" }}
        />
    );
}

function BatchesTab({ token, cohortsById, refreshKey, onCreateBatch, onEditBatch, onLoaded, bumpRefresh }: { token: string; cohortsById: Map<string, Cohort>; refreshKey: number; onCreateBatch: () => void; onEditBatch: (batch: Batch) => void; onLoaded: (all: Batch[]) => void; bumpRefresh: () => void }) {
    const c = useThemeColors();
    const notifications = useNotifications();
    const getKey = (pageIndex: number, previousPageData: any) => {
        if (!token) return null;
        if (previousPageData && !previousPageData.hasMore) return null; // reached the end
        return [`/admin/batches?limit=${BATCH_PAGE_SIZE}&offset=${pageIndex * BATCH_PAGE_SIZE}`, token, refreshKey];
    };

    const { data, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite(getKey, swrFetcher);
    useLiveRefresh(() => { mutate(); });

    // useSWRInfinite keeps its `size` across a key-shape change (refreshKey
    // bump on batch creation) - without resetting it explicitly, creating a
    // batch would re-fetch N pages at once instead of restarting from page 1.
    useEffect(() => {
        setSize(1);
    }, [refreshKey]);

    const allBatches: Batch[] = data ? data.flatMap((page) => page?.batches || []) : [];
    const [selectedBatch, setSelectedBatch] = useScreen<Batch | null>("timings", null, (id) => allBatches.find((b) => b.id === id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allBatches is derived from data
    useEffect(() => { onLoaded(allBatches); }, [data]);
    const hasMore = data && data.length > 0 ? data[data.length - 1]?.hasMore : false;

    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [search, setSearch] = useState("");
    const batches = allBatches.filter((b) => {
        if (b.isEvaluation) return false;
        if (statusFilter === "complete" && !b.isCompleted) return false;
        if (statusFilter === "ongoing" && b.isCompleted) return false;
        if (search.trim() && !batchSearchText(b).toLowerCase().includes(search.trim().toLowerCase())) return false;
        return true;
    });

    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const toggleSelect = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };
    const allVisibleSelected = batches.length > 0 && batches.every((b) => selectedIds.has(b.id));
    const toggleSelectAll = () => {
        setSelectedIds((prev) => {
            if (allVisibleSelected) {
                const next = new Set(prev);
                batches.forEach((b) => next.delete(b.id));
                return next;
            }
            const next = new Set(prev);
            batches.forEach((b) => next.add(b.id));
            return next;
        });
    };

    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const handleBulkDelete = async () => {
        setDeleting(true);
        try {
            const data = await apiFetch("/admin/batches", token, {
                method: "DELETE",
                body: JSON.stringify({ batchIds: Array.from(selectedIds) }),
            });
            if (!data.success) throw new Error(data.error || "Failed to delete batches");
            notifications.show({
                title: "Deleted",
                message: `${selectedIds.size} batch${selectedIds.size === 1 ? "" : "es"} moved to Deleted. Schedules, recordings and payment history are kept - undo it from the Deleted tab any time.`,
                color: "teal",
            });
            setSelectedIds(new Set());
            setConfirmDeleteOpen(false);
            mutate();
            bumpRefresh();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
        }
    };

    const sentinelRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!hasMore || isValidating) return;
        const el = sentinelRef.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) setSize((s) => s + 1);
            },
            { rootMargin: "200px" },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasMore, isValidating, setSize]);

    return (
        <div>
            <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold rounded-full px-3 py-1" style={{ backgroundColor: colors.primary, color: "#FFFFFF" }}>
                        {batches.length} shown
                    </span>
                    <Select
                        placeholder="Status"
                        value={statusFilter}
                        onChange={(v) => setStatusFilter(v || "all")}
                        data={[
                            { value: "all", label: "All statuses" },
                            { value: "ongoing", label: "Ongoing" },
                            { value: "complete", label: "Complete" },
                        ]}
                        style={{ width: 140 }}
                    />
                </div>
                <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                    <BatchSearchInput value={search} onChange={setSearch} />
                    <Button leftSection={<Plus size={16} />} color="primary" onClick={onCreateBatch}>
                        Create Batch
                    </Button>
                </div>
            </div>

            {!isLoading && batches.length > 0 && (
                <div className="flex items-center justify-between gap-3 mb-4 p-2.5 rounded-lg" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                    <Checkbox
                        label={`Select all ${batches.length} shown`}
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                    />
                    {selectedIds.size > 0 && (
                        <Button
                            size="xs"
                            color="red"
                            variant="outline"
                            leftSection={<Trash1 size={14} />}
                            onClick={() => setConfirmDeleteOpen(true)}
                        >
                            Delete {selectedIds.size} selected
                        </Button>
                    )}
                </div>
            )}

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            )}

            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed rounded-xl p-12 text-center" style={{ borderColor: c.border }}>
                    <UserMultiple1 size={40} className="opacity-30 mx-auto mb-3" style={{ color: c.textMuted }} />
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        {allBatches.length === 0
                            ? "No batches yet. Create one to allocate a teacher and students to a schedule."
                            : "No batches match these filters."}
                    </p>
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <div>
                    <div className="space-y-4">
                        <BatchList>
                        {batches.map((b) => (
                            <BatchCard
                                key={b.id}
                                batch={b}
                                cohortName={cohortsById.get(b.cohortId)?.name}
                                onEdit={onEditBatch}
                                onViewSchedule={(batch) => setSelectedBatch((prev) => (prev?.id === batch.id ? null : batch))}
                                isSelected={selectedBatch?.id === b.id}
                                selectable
                                selected={selectedIds.has(b.id)}
                                onToggleSelect={toggleSelect}
                            />
                        ))}
                        </BatchList>
                        {hasMore && (
                            <div ref={sentinelRef} className="flex justify-center py-6">
                                <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                            </div>
                        )}
                    </div>
                    {selectedBatch && (
                            <ScheduleDrawer
                                batch={selectedBatch}
                                cohortName={cohortsById.get(selectedBatch.cohortId)?.name}
                                onClose={() => setSelectedBatch(null)}
                                onEdit={onEditBatch}
                            />
                    )}
                </div>
            )}

            <ConfirmModal
                opened={confirmDeleteOpen}
                onClose={() => setConfirmDeleteOpen(false)}
                onConfirm={handleBulkDelete}
                loading={deleting}
                danger
                title={`Delete ${selectedIds.size} batch${selectedIds.size === 1 ? "" : "es"}?`}
                message="This hides the selected batches from schedules and listings. Nothing is actually erased - classes, recordings and payment history stay intact, and you can restore them from the Deleted tab at any time."
                confirmLabel="Delete"
            />
        </div>
    );
}

// Admin-scheduled teacher-applicant evaluation classes (batches.isEvaluation)
// used to show up mixed into the main Batches tab - confusing since they're
// not real student batches, just a shadow "batch" the eval-class feature
// reuses for scheduling. Own tab, read-only.
function EvaluationBatchesTab({ token, cohortsById, refreshKey }: { token: string; cohortsById: Map<string, Cohort>; refreshKey: number }) {
    const c = useThemeColors();
    const { data, isLoading } = useSWR(
        token ? [`/admin/batches?limit=100`, token, refreshKey] : null,
        swrFetcher,
    );
    const allEvalBatches: Batch[] = (data?.batches || []).filter((b: Batch) => b.isEvaluation);
    const [search, setSearch] = useState("");
    const batches = search.trim()
        ? allEvalBatches.filter((b) => batchSearchText(b).toLowerCase().includes(search.trim().toLowerCase()))
        : allEvalBatches;

    return (
        <div>
            {allEvalBatches.length > 0 && (
                <div className="mb-4">
                    <BatchSearchInput value={search} onChange={setSearch} placeholder="Search evaluation classes by name or teacher..." />
                </div>
            )}
            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            )}
            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed rounded-xl p-12 text-center" style={{ borderColor: c.border }}>
                    <UserMultiple1 size={40} className="opacity-30 mx-auto mb-3" style={{ color: c.textMuted }} />
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        {search.trim() ? "No evaluation classes match your search." : "No evaluation classes scheduled right now."}
                    </p>
                </div>
            )}
            {!isLoading && batches.length > 0 && (
                <BatchList>
                    {batches.map((b) => (
                        <BatchCard key={b.id} batch={b} cohortName={cohortsById.get(b.cohortId)?.name} />
                    ))}
                </BatchList>
            )}
        </div>
    );
}

function DeletedBatchesTab({ token, cohortsById, refreshKey, bumpRefresh }: { token: string; cohortsById: Map<string, Cohort>; refreshKey: number; bumpRefresh: () => void }) {
    const c = useThemeColors();
    const notifications = useNotifications();
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/batches?status=deleted&limit=100`, token, refreshKey] : null,
        swrFetcher,
    );
    const allBatches: Batch[] = data?.batches || [];
    const [search, setSearch] = useState("");
    const batches = search.trim()
        ? allBatches.filter((b) => batchSearchText(b).toLowerCase().includes(search.trim().toLowerCase()))
        : allBatches;
    const [restoringId, setRestoringId] = useState<string | null>(null);

    const handleRestore = async (batch: Batch) => {
        setRestoringId(batch.id);
        try {
            const res = await apiFetch("/admin/batches/restore", token, {
                method: "POST",
                body: JSON.stringify({ batchIds: [batch.id] }),
            });
            if (!res.success) throw new Error(res.error || "Failed to restore batch");
            notifications.show({ title: "Restored", message: `"${batch.name}" is back in Batches.`, color: "teal" });
            mutate();
            bumpRefresh();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setRestoringId(null);
        }
    };

    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const toggleSelect = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };
    const allVisibleSelected = batches.length > 0 && batches.every((b) => selectedIds.has(b.id));
    const toggleSelectAll = () => {
        setSelectedIds((prev) => {
            if (allVisibleSelected) {
                const next = new Set(prev);
                batches.forEach((b) => next.delete(b.id));
                return next;
            }
            const next = new Set(prev);
            batches.forEach((b) => next.add(b.id));
            return next;
        });
    };

    const [confirmPermanentOpen, setConfirmPermanentOpen] = useState(false);
    const [permanentlyDeleting, setPermanentlyDeleting] = useState(false);
    const handlePermanentDelete = async () => {
        setPermanentlyDeleting(true);
        try {
            const res = await apiFetch("/admin/batches/permanent", token, {
                method: "DELETE",
                body: JSON.stringify({ batchIds: Array.from(selectedIds) }),
            });
            if (!res.success) throw new Error(res.error || "Failed to permanently delete batches");
            notifications.show({
                title: "Permanently deleted",
                message: `${selectedIds.size} batch${selectedIds.size === 1 ? "" : "es"} and all their classes, recordings and payment history are gone for good.`,
                color: "teal",
            });
            setSelectedIds(new Set());
            setConfirmPermanentOpen(false);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setPermanentlyDeleting(false);
        }
    };

    return (
        <div>
            {allBatches.length > 0 && (
                <div className="mb-4">
                    <BatchSearchInput value={search} onChange={setSearch} placeholder="Search deleted batches by name, subject, or teacher..." />
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <div className="flex items-center justify-between gap-3 mb-4 p-2.5 rounded-lg" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                    <Checkbox
                        label={`Select all ${batches.length} shown`}
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                    />
                    {selectedIds.size > 0 && (
                        <Button
                            size="xs"
                            color="red"
                            leftSection={<Trash1 size={14} />}
                            onClick={() => setConfirmPermanentOpen(true)}
                        >
                            Delete {selectedIds.size} selected permanently
                        </Button>
                    )}
                </div>
            )}

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            )}

            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed rounded-xl p-12 text-center" style={{ borderColor: c.border }}>
                    <Trash1 size={40} className="opacity-30 mx-auto mb-3" style={{ color: c.textMuted }} />
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        {search.trim()
                            ? "No deleted batches match your search."
                            : "No deleted batches. Batches you delete show up here, hidden from schedules everywhere else, until you restore them."}
                    </p>
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <BatchList>
                    {batches.map((b) => (
                        <BatchCard
                            key={b.id}
                            batch={b}
                            cohortName={cohortsById.get(b.cohortId)?.name}
                            onRestore={handleRestore}
                            restoring={restoringId === b.id}
                            selectable
                            selected={selectedIds.has(b.id)}
                            onToggleSelect={toggleSelect}
                        />
                    ))}
                </BatchList>
            )}

            <ConfirmModal
                opened={confirmPermanentOpen}
                onClose={() => setConfirmPermanentOpen(false)}
                onConfirm={handlePermanentDelete}
                loading={permanentlyDeleting}
                danger
                title={`Permanently delete ${selectedIds.size} batch${selectedIds.size === 1 ? "" : "es"}?`}
                message="This is the real delete: the batch, its classes/schedules, recordings, and payment history are erased for good. This cannot be undone."
                confirmLabel="Delete permanently"
            />
        </div>
    );
}

function ChangeRequestDetailModal({ request, token, onClose, onUpdated }: { request: BatchChangeRequest | null; token: string; onClose: () => void; onUpdated: () => void }) {
    const notifications = useNotifications();
    const [reviewNote, setReviewNote] = useState(request?.reviewNote || "");
    const [busy, setBusy] = useState<"APPROVED" | "REJECTED" | null>(null);

    if (!request) return null;

    const handleDecide = async (decision: "APPROVED" | "REJECTED") => {
        setBusy(decision);
        try {
            const res = await apiFetch(`/admin/batch-change-requests/${request.id}/decide`, token, {
                method: "PATCH",
                body: JSON.stringify({ decision, reviewNote: reviewNote.trim() || null }),
            });
            if (!res.success) throw new Error(res.error || "Failed to update request");
            notifications.show({
                title: decision === "APPROVED" ? "Batch changed" : "Rejected",
                message: decision === "APPROVED"
                    ? `${request.studentName} moved from ${request.currentBatchName} to ${request.targetBatchName}.`
                    : `Request from ${request.studentName} marked rejected.`,
                color: decision === "REJECTED" ? "red" : "teal",
            });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setBusy(null);
        }
    };

    return (
        <Modal opened={!!request} onClose={onClose} title={request.studentName} size="lg" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={CHANGE_REQUEST_STATUS_TONE[request.status]}>{request.status}</Chip>
                    <span className="text-xs text-slate-500">
                        Requested {new Date(request.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 dark:bg-white/5 text-sm">
                    <span className="font-semibold text-[#11224E] dark:text-white">{request.currentBatchName}</span>
                    <DoubleArrow size={14} className="text-slate-400 shrink-0" />
                    <span className="font-semibold text-[#F87B1B]">{request.targetBatchName}</span>
                </div>

                <div>
                    <p className="text-xs text-slate-500 mb-1">Student's reason</p>
                    <p className="text-sm">{request.reason}</p>
                </div>

                {request.attachmentUrl && (
                    <a href={request.attachmentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: colors.primary }}>
                        <FileText size={16} /> View attachment
                    </a>
                )}

                <Textarea
                    label="Review note (optional)"
                    placeholder="Internal note about this decision..."
                    minRows={3}
                    value={reviewNote}
                    onChange={setReviewNote}
                />

                {request.status === "PENDING" ? (
                    <div className="flex items-center justify-end gap-2 flex-wrap">
                        <Button variant="outline" color={colors.danger} loading={busy === "REJECTED"} leftSection={<Close size={15} />} onClick={() => handleDecide("REJECTED")}>
                            Reject
                        </Button>
                        <Button color="primary" loading={busy === "APPROVED"} leftSection={<Check size={15} />} onClick={() => handleDecide("APPROVED")}>
                            Approve
                        </Button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2 rounded-lg p-3 text-white text-sm" style={{ backgroundColor: request.status === "APPROVED" ? colors.success : colors.danger }}>
                        <DoubleArrow size={16} /> Already {request.status.toLowerCase()}.
                    </div>
                )}
            </div>
        </Modal>
    );
}

function ChangeRequestsTab({ token, refreshKey, highlightId }: { token: string; refreshKey: number; highlightId?: string }) {
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/batch-change-requests`, token, refreshKey] : null,
        swrFetcher,
    );
    const requests: BatchChangeRequest[] = data?.requests || [];
    const [selected, setSelected] = useState<BatchChangeRequest | null>(null);

    // Auto-open the flagged request from a BATCH change-request notification.
    useEffect(() => {
        if (!highlightId || requests.length === 0) return;
        const match = requests.find((r) => r.id === highlightId);
        if (match) setSelected(match);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [highlightId, requests.length]);

    const columns: ManagementTableColumn<BatchChangeRequest>[] = [
        { key: "student", label: "Student", render: (r) => <span className="font-medium">{r.studentName}</span> },
        {
            key: "move",
            label: "Batch change",
            render: (r) => (
                <span className="inline-flex items-center gap-1.5 text-sm">
                    {r.currentBatchName} <DoubleArrow size={12} className="text-slate-400" /> {r.targetBatchName}
                </span>
            ),
        },
        { key: "reason", label: "Reason", render: (r) => <span className="text-sm text-slate-500 line-clamp-1 max-w-[220px]">{r.reason}</span> },
        { key: "status", label: "Status", render: (r) => <Chip tone={CHANGE_REQUEST_STATUS_TONE[r.status]}>{r.status}</Chip> },
        {
            key: "createdAt",
            label: "Requested",
            render: (r) => new Date(r.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" }),
        },
    ];

    return (
        <div>
            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            )}

            {!isLoading && requests.length === 0 && (
                <div className="border-2 border-dashed rounded-xl p-12 text-center border-slate-200 dark:border-slate-800">
                    <DoubleArrow size={40} className="opacity-30 mx-auto mb-3 text-slate-400" />
                    <p className="text-sm text-slate-500">No batch change requests yet. Students can request a move from My Batches.</p>
                </div>
            )}

            {!isLoading && requests.length > 0 && (
                <ManagementTable
                    columns={columns}
                    rows={requests}
                    getId={(r) => r.id}
                    getSearchText={(r) => `${r.studentName} ${r.currentBatchName} ${r.targetBatchName} ${r.reason}`}
                    onRowClick={(r) => setSelected(r)}
                    highlightId={highlightId}
                />
            )}

            <ChangeRequestDetailModal
                request={selected}
                token={token}
                onClose={() => setSelected(null)}
                onUpdated={() => mutate()}
            />
        </div>
    );
}

export default function AdminBatchesPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const searchParams = useSearchParams();
    const [modalOpened, setModalOpened] = useScreen("new-batch", false);
    const [activeTab, setActiveTab] = useState(() => {
        const t = searchParams.get("tab");
        return t === "change-requests" ? "change-requests" : "batches";
    });
    const highlightId = searchParams.get("highlight") || undefined;
    const [refreshKey, setRefreshKey] = useState(0);
    const [known, setKnown] = useState<Batch[]>([]);
    const [editingBatch, setEditingBatch] = useScreen<Batch | null>("edit-batch", null, (id) => known.find((b) => b.id === id));

    const { data: cohortsData } = useSWR(token ? ["/admin/cohorts", token] : null, swrFetcher);
    const cohortList: Cohort[] = cohortsData?.cohorts || [];
    const cohortsById = useMemo(() => new Map(cohortList.map((c) => [c.id, c])), [cohortList]);

    const { data: batchesStatsData } = useSWR(
        token ? ["/admin/batches/stats", token, refreshKey] : null,
        swrFetcher,
    );
    const batchesStats = batchesStatsData?.stats;

    const occupancyPct = batchesStats && batchesStats.totalCapacity > 0
        ? Math.round((batchesStats.totalEnrolled / batchesStats.totalCapacity) * 1000) / 10
        : 0;

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1280px] mx-auto">
                {batchesStats && (
                    <StatStrip className="mb-5">
                        <StatCard label="Active Batches" value={batchesStats.activeBatches} hint="Currently running" icon={<UserMultiple4 size={20} />} />
                        <StatCard
                            label="Total Enrolled"
                            value={`${batchesStats.totalEnrolled} / ${batchesStats.totalCapacity}`}
                            hint={`${occupancyPct}% occupancy`}
                            icon={<UserMultiple1 size={20} />}
                        />
                        <StatCard label="Avg Batch Size" value={batchesStats.avgBatchSize} hint="Students per batch" icon={<BarChart2 size={20} />} />
                        <StatCard label="Full Batches" value={batchesStats.fullBatches} hint="At max capacity" icon={<UserMultiple1 size={20} />} />
                    </StatStrip>
                )}

                <Tabs
                    value={activeTab}
                    onChange={setActiveTab}
                    className="mb-5"
                    items={[
                        { value: "batches", label: "Batches", icon: <UserMultiple1 size={16} /> },
                        { value: "evaluation", label: "Evaluation", icon: <Hat1 size={16} /> },
                        { value: "change-requests", label: "Change Requests", icon: <DoubleArrow size={16} /> },
                        { value: "deleted", label: "Deleted", icon: <Reload size={16} /> },
                    ]}
                />

                {activeTab === "batches" && (
                    <BatchesTab token={token} cohortsById={cohortsById} refreshKey={refreshKey} onCreateBatch={() => setModalOpened(true)} onEditBatch={setEditingBatch} onLoaded={setKnown} bumpRefresh={() => setRefreshKey((k) => k + 1)} />
                )}
                {activeTab === "evaluation" && (
                    <EvaluationBatchesTab token={token} cohortsById={cohortsById} refreshKey={refreshKey} />
                )}
                {activeTab === "change-requests" && (
                    <ChangeRequestsTab token={token} refreshKey={refreshKey} highlightId={highlightId} />
                )}
                {activeTab === "deleted" && (
                    <DeletedBatchesTab token={token} cohortsById={cohortsById} refreshKey={refreshKey} bumpRefresh={() => setRefreshKey((k) => k + 1)} />
                )}
            </div>

            <CreateBatchModal
                opened={modalOpened}
                onClose={() => setModalOpened(false)}
                token={token}
                onCreated={() => {
                    setModalOpened(false);
                    setRefreshKey((k) => k + 1);
                    setActiveTab("batches");
                }}
            />

            <EditBatchModal
                key={editingBatch?.id || "no-edit"}
                opened={!!editingBatch}
                onClose={() => setEditingBatch(null)}
                token={token}
                batch={editingBatch}
                onSaved={() => {
                    setEditingBatch(null);
                    setRefreshKey((k) => k + 1);
                }}
            />
        </div>
    );
}
