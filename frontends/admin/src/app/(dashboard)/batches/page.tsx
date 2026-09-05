"use client";
import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { useHighlightFromQuery } from "@/hooks/useHighlightFromQuery";
import { IconUsers, IconUserQuestion, IconPlus, IconClockHour4, IconUsersGroup, IconChartBar, IconArrowsExchange, IconTrash, IconRestore, IconRefresh, IconSchool, IconSearch } from "@tabler/icons-react";
import { Tabs, SegmentedControl, Stack, Paper, Text, Loader, Badge, Group, Button, SimpleGrid, Select, Checkbox, TextInput } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { radii } from "@/theme/tokens";
import useSWR from "swr";
import useSWRInfinite from "swr/infinite";
import { Batch, DemoRequest } from "./types";
import { BatchCard } from "./components/BatchCard";
import { DemoRequestCard } from "./components/DemoRequestCard";
import { CreateBatchModal } from "./components/CreateBatchModal";
import { ApproveBatchModal } from "./components/ApproveBatchModal";
import { EditBatchModal } from "./components/EditBatchModal";
import { StatCard } from "@/components/ui/StatCard";

const BATCH_PAGE_SIZE = 20;

const swrFetcher = async ([url, token]: [string, string, number?]) => apiFetch(url, token);

function batchSearchText(b: Batch): string {
    return `${b.name} ${b.subject} ${b.grade} ${b.teacherName || ""} ${(b.students || []).map((s) => `${s.name} ${s.email}`).join(" ")}`;
}

function BatchSearchInput({ value, onChange, placeholder = "Search by batch name, subject, grade, teacher, or student..." }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
        <TextInput
            placeholder={placeholder}
            leftSection={<IconSearch size={16} />}
            value={value}
            onChange={(e) => onChange(e.currentTarget.value)}
            w={380}
        />
    );
}

function BatchesTab({ token, refreshKey, onCreateBatch, onEditBatch, bumpRefresh }: { token: string; refreshKey: number; onCreateBatch: () => void; onEditBatch: (batch: Batch) => void; bumpRefresh: () => void }) {
    const getKey = (pageIndex: number, previousPageData: any) => {
        if (!token) return null;
        if (previousPageData && !previousPageData.hasMore) return null; // reached the end
        return [`/admin/batches?approved=true&limit=${BATCH_PAGE_SIZE}&offset=${pageIndex * BATCH_PAGE_SIZE}`, token, refreshKey];
    };

    const { data, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite(getKey, swrFetcher);

    // useSWRInfinite keeps its `size` across a key-shape change (refreshKey
    // bump on batch creation) — without resetting it explicitly, creating a
    // batch would re-fetch N pages at once instead of restarting from page 1.
    useEffect(() => {
        setSize(1);
    }, [refreshKey]);

    const allBatches: Batch[] = data ? data.flatMap((page) => page?.batches || []) : [];
    const hasMore = data && data.length > 0 ? data[data.length - 1]?.hasMore : false;

    const [typeFilter, setTypeFilter] = useState<string>("all");
    const [statusFilter, setStatusFilter] = useState<string>("all");
    const [search, setSearch] = useState("");
    const batches = allBatches.filter((b) => {
        if (b.isEvaluation) return false;
        if (typeFilter === "demo" && !b.isDemo) return false;
        if (typeFilter === "batch" && b.isDemo) return false;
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
                message: `${selectedIds.size} batch${selectedIds.size === 1 ? "" : "es"} moved to Deleted. Schedules, recordings and payment history are kept — undo it from the Deleted tab any time.`,
                color: "green",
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
            <Group justify="space-between" mb="md" wrap="wrap">
                <Group gap="sm">
                    <Badge color="blue" size="lg" radius="xl" variant="light">{batches.length} shown</Badge>
                    <Select
                        placeholder="Type"
                        value={typeFilter}
                        onChange={(v) => setTypeFilter(v || "all")}
                        data={[
                            { value: "all", label: "All types" },
                            { value: "demo", label: "Demo" },
                            { value: "batch", label: "Paid batch" },
                        ]}
                        size="sm"
                        w={140}
                        allowDeselect={false}
                    />
                    <Select
                        placeholder="Status"
                        value={statusFilter}
                        onChange={(v) => setStatusFilter(v || "all")}
                        data={[
                            { value: "all", label: "All statuses" },
                            { value: "ongoing", label: "Ongoing" },
                            { value: "complete", label: "Complete" },
                        ]}
                        size="sm"
                        w={140}
                        allowDeselect={false}
                    />
                </Group>
                <Group gap="sm" wrap="wrap">
                    <BatchSearchInput value={search} onChange={setSearch} />
                    <Button leftSection={<IconPlus size={16} />} color="var(--primary)" onClick={onCreateBatch}>
                        Create Batch
                    </Button>
                </Group>
            </Group>

            {!isLoading && batches.length > 0 && (
                <Group justify="space-between" mb="md" p="xs" className="bg-[var(--surface-card)] border border-[var(--border)] rounded-lg">
                    <Checkbox
                        label={`Select all ${batches.length} shown`}
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        size="sm"
                    />
                    {selectedIds.size > 0 && (
                        <Button
                            size="xs"
                            color="red"
                            variant="light"
                            leftSection={<IconTrash size={14} />}
                            onClick={() => setConfirmDeleteOpen(true)}
                        >
                            Delete {selectedIds.size} selected
                        </Button>
                    )}
                </Group>
            )}

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>
            )}

            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed border-[var(--border)] rounded-xl p-12 text-center">
                    <IconUsers size={40} className="text-[var(--text-muted)] opacity-30 mx-auto mb-3" />
                    <p className="text-[var(--text-muted)] text-sm">
                        {allBatches.length === 0
                            ? "No batches yet. Create one to allocate a teacher and students to a schedule."
                            : "No batches match these filters."}
                    </p>
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <div className="space-y-4">
                    {batches.map((b) => (
                        <BatchCard
                            key={b.id}
                            batch={b}
                            onEdit={onEditBatch}
                            selectable
                            selected={selectedIds.has(b.id)}
                            onToggleSelect={toggleSelect}
                        />
                    ))}
                </div>
            )}

            {hasMore && (
                <div ref={sentinelRef} className="flex justify-center py-6">
                    <Loader size="sm" color="blue" />
                </div>
            )}

            <ConfirmModal
                opened={confirmDeleteOpen}
                onClose={() => setConfirmDeleteOpen(false)}
                onConfirm={handleBulkDelete}
                loading={deleting}
                danger
                title={`Delete ${selectedIds.size} batch${selectedIds.size === 1 ? "" : "es"}?`}
                message="This hides the selected batches from schedules and listings. Nothing is actually erased — classes, recordings and payment history stay intact, and you can restore them from the Deleted tab at any time."
                confirmLabel="Delete"
            />
        </div>
    );
}

// Admin-scheduled teacher-applicant evaluation classes (batches.isEvaluation)
// used to show up mixed into the main Batches tab — confusing since they're
// not real student batches, just a shadow "batch" the eval-class feature
// reuses for scheduling. Own tab, read-only (no edit/delete — eval batches
// are managed from the Teacher Applications flow, not here).
function EvaluationBatchesTab({ token, refreshKey }: { token: string; refreshKey: number }) {
    const { data, isLoading } = useSWR(
        token ? [`/admin/batches?approved=true&limit=100`, token, refreshKey] : null,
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
                <Group mb="md">
                    <BatchSearchInput value={search} onChange={setSearch} placeholder="Search evaluation classes by name or teacher..." />
                </Group>
            )}
            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>
            )}
            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed border-[var(--border)] rounded-xl p-12 text-center">
                    <IconUsers size={40} className="text-[var(--text-muted)] opacity-30 mx-auto mb-3" />
                    <p className="text-[var(--text-muted)] text-sm">
                        {search.trim() ? "No evaluation classes match your search." : "No evaluation classes scheduled right now."}
                    </p>
                </div>
            )}
            {!isLoading && batches.length > 0 && (
                <div className="space-y-4">
                    {batches.map((b) => (
                        <BatchCard key={b.id} batch={b} />
                    ))}
                </div>
            )}
        </div>
    );
}

function DeletedBatchesTab({ token, refreshKey, bumpRefresh }: { token: string; refreshKey: number; bumpRefresh: () => void }) {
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
            notifications.show({ title: "Restored", message: `"${batch.name}" is back in Batches.`, color: "green" });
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
                color: "green",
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
                <Group mb="md">
                    <BatchSearchInput value={search} onChange={setSearch} placeholder="Search deleted batches by name, subject, or teacher..." />
                </Group>
            )}

            {!isLoading && batches.length > 0 && (
                <Group justify="space-between" mb="md" p="xs" className="bg-[var(--surface-card)] border border-[var(--border)] rounded-lg">
                    <Checkbox
                        label={`Select all ${batches.length} shown`}
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        size="sm"
                    />
                    {selectedIds.size > 0 && (
                        <Button
                            size="xs"
                            color="red"
                            leftSection={<IconTrash size={14} />}
                            onClick={() => setConfirmPermanentOpen(true)}
                        >
                            Delete {selectedIds.size} selected permanently
                        </Button>
                    )}
                </Group>
            )}

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>
            )}

            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed border-[var(--border)] rounded-xl p-12 text-center">
                    <IconTrash size={40} className="text-[var(--text-muted)] opacity-30 mx-auto mb-3" />
                    <p className="text-[var(--text-muted)] text-sm">
                        {search.trim()
                            ? "No deleted batches match your search."
                            : "No deleted batches. Batches you delete show up here, hidden from schedules everywhere else, until you restore them."}
                    </p>
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <div className="space-y-4">
                    {batches.map((b) => (
                        <BatchCard
                            key={b.id}
                            batch={b}
                            onRestore={handleRestore}
                            restoring={restoringId === b.id}
                            selectable
                            selected={selectedIds.has(b.id)}
                            onToggleSelect={toggleSelect}
                        />
                    ))}
                </div>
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

function PendingApprovalTab({ token, refreshKey, onApprove, bumpRefresh }: { token: string; refreshKey: number; onApprove: (batch: Batch) => void; bumpRefresh: () => void }) {
    const [reviewStatus, setReviewStatus] = useState("pending");
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/batches?reviewStatus=${reviewStatus}&limit=100`, token, refreshKey] : null,
        swrFetcher,
    );
    const allFetchedBatches: Batch[] = data?.batches || [];
    const [search, setSearch] = useState("");
    const batches = search.trim()
        ? allFetchedBatches.filter((b) => batchSearchText(b).toLowerCase().includes(search.trim().toLowerCase()))
        : allFetchedBatches;

    const [rejectingBatch, setRejectingBatch] = useState<Batch | null>(null);
    const [rejecting, setRejecting] = useState(false);
    const handleReject = async () => {
        if (!rejectingBatch) return;
        setRejecting(true);
        try {
            const res = await apiFetch(`/admin/batches/${rejectingBatch.id}/reject`, token, { method: "PATCH" });
            if (!res.success) throw new Error(res.error || "Failed to reject batch");
            notifications.show({ title: "Rejected", message: `"${rejectingBatch.name}" was declined.`, color: "red" });
            setRejectingBatch(null);
            mutate();
            bumpRefresh();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setRejecting(false);
        }
    };

    return (
        <div>
            <Group mb="lg" gap="md" wrap="wrap">
                <SegmentedControl
                    value={reviewStatus}
                    onChange={setReviewStatus}
                    data={[
                        { label: "Pending", value: "pending" },
                        { label: "Approved", value: "approved" },
                        { label: "Rejected", value: "rejected" },
                        { label: "All", value: "all" },
                    ]}
                    color="var(--primary)"
                    radius={radii.md}
                />
                <BatchSearchInput value={search} onChange={setSearch} placeholder="Search pending-approval batches by name, subject, or teacher..." />
            </Group>

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>
            )}

            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed border-[var(--border)] rounded-xl p-12 text-center">
                    <IconClockHour4 size={40} className="text-[var(--text-muted)] opacity-30 mx-auto mb-3" />
                    <p className="text-[var(--text-muted)] text-sm">
                        {search.trim()
                            ? "No batches match your search."
                            : reviewStatus === "pending"
                            ? "No batches pending approval - auto-pooled bundle purchases from course-selection show up here."
                            : `No ${reviewStatus === "all" ? "" : reviewStatus + " "}batches found.`}
                    </p>
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <Stack gap="md">
                    {batches.map((b) => (
                        <div key={b.id} className="relative">
                            <BatchCard batch={b} />
                            {!b.approved && !b.isRejected && (
                                <Group justify="flex-end" gap="xs" mt="xs">
                                    <Button size="xs" color="red" variant="light" onClick={() => setRejectingBatch(b)}>
                                        Reject
                                    </Button>
                                    <Button size="xs" color="ocean" onClick={() => onApprove(b)}>
                                        Approve
                                    </Button>
                                </Group>
                            )}
                        </div>
                    ))}
                </Stack>
            )}

            <ConfirmModal
                opened={!!rejectingBatch}
                onClose={() => setRejectingBatch(null)}
                onConfirm={handleReject}
                loading={rejecting}
                danger
                title={`Reject "${rejectingBatch?.name}"?`}
                message="This declines the pending purchase batch. It stays visible under the Rejected filter as a record, and any purchasers are notified. This cannot be undone from here — an admin would need to manually follow up."
                confirmLabel="Reject"
            />
        </div>
    );
}

// Renewal-in-flight batches are a normal draft batch under the hood (see
// renewalControllers.ts — same approved=false shape as an auto-pooled
// purchase), so "same process as batch approval" is literal: this tab reuses
// the exact same onApprove/reject wiring and ApproveBatchModal as
// PendingApprovalTab above, just scoped to renewedFromBatchId != null.
function RenewalRequestsTab({ token, refreshKey, onApprove, bumpRefresh }: { token: string; refreshKey: number; onApprove: (batch: Batch) => void; bumpRefresh: () => void }) {
    const [reviewStatus, setReviewStatus] = useState("renewal");
    // 'renewal' is the backend's own filter (approved=false, not rejected,
    // renewedFromBatchId set) for the pending sub-view. 'approved'/'rejected'
    // have no renewal-specific backend filter — those come back mixed with
    // every other batch, so this tab narrows them client-side.
    const fetchStatus = reviewStatus === "renewal" ? "renewal" : reviewStatus;
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/batches?reviewStatus=${fetchStatus}&limit=100`, token, refreshKey] : null,
        swrFetcher,
    );
    const allBatches: Batch[] = data?.batches || [];
    const scopedBatches = reviewStatus === "renewal" ? allBatches : allBatches.filter((b) => !!b.renewedFromBatchId);
    const [search, setSearch] = useState("");
    const batches = search.trim()
        ? scopedBatches.filter((b) => batchSearchText(b).toLowerCase().includes(search.trim().toLowerCase()))
        : scopedBatches;

    const [rejectingBatch, setRejectingBatch] = useState<Batch | null>(null);
    const [rejecting, setRejecting] = useState(false);
    const handleReject = async () => {
        if (!rejectingBatch) return;
        setRejecting(true);
        try {
            const res = await apiFetch(`/admin/batches/${rejectingBatch.id}/reject`, token, { method: "PATCH" });
            if (!res.success) throw new Error(res.error || "Failed to reject renewal");
            notifications.show({ title: "Rejected", message: `Renewal of "${rejectingBatch.renewedFromBatchName || rejectingBatch.name}" was declined — the student can renew again.`, color: "red" });
            setRejectingBatch(null);
            mutate();
            bumpRefresh();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setRejecting(false);
        }
    };

    return (
        <div>
            <Group mb="lg" gap="md" wrap="wrap">
                <SegmentedControl
                    value={reviewStatus}
                    onChange={setReviewStatus}
                    data={[
                        { label: "Pending", value: "renewal" },
                        { label: "Approved", value: "approved" },
                        { label: "Rejected", value: "rejected" },
                    ]}
                    color="var(--primary)"
                    radius={radii.md}
                />
                <BatchSearchInput value={search} onChange={setSearch} placeholder="Search renewals by batch name, subject, or teacher..." />
            </Group>

            {isLoading && (
                <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>
            )}

            {!isLoading && batches.length === 0 && (
                <div className="border-2 border-dashed border-[var(--border)] rounded-xl p-12 text-center">
                    <IconRefresh size={40} className="text-[var(--text-muted)] opacity-30 mx-auto mb-3" />
                    <p className="text-[var(--text-muted)] text-sm">
                        {search.trim()
                            ? "No renewal requests match your search."
                            : reviewStatus === "renewal"
                            ? "No renewal requests pending — a student renewing a completed batch shows up here."
                            : `No ${reviewStatus} renewals found.`}
                    </p>
                </div>
            )}

            {!isLoading && batches.length > 0 && (
                <Stack gap="md">
                    {batches.map((b) => (
                        <div key={b.id} className="relative">
                            <BatchCard batch={b} />
                            {!b.approved && !b.isRejected && (
                                <Group justify="flex-end" gap="xs" mt="xs">
                                    <Button size="xs" color="red" variant="light" onClick={() => setRejectingBatch(b)}>
                                        Reject
                                    </Button>
                                    <Button size="xs" color="ocean" onClick={() => onApprove(b)}>
                                        Approve
                                    </Button>
                                </Group>
                            )}
                        </div>
                    ))}
                </Stack>
            )}

            <ConfirmModal
                opened={!!rejectingBatch}
                onClose={() => setRejectingBatch(null)}
                onConfirm={handleReject}
                loading={rejecting}
                danger
                title={`Reject this renewal?`}
                message="This declines the renewal request. The student is notified and can simply renew again — this cannot be undone from here."
                confirmLabel="Reject"
            />
        </div>
    );
}

function DemoRequestsTab({
    token,
    refreshKey,
    onCreateBatch,
}: {
    token: string;
    refreshKey: number;
    onCreateBatch: (prefill: { studentId: string; requestId?: string; subjects?: string[]; grade?: string; board?: string; isDemo: boolean; studentName?: string; demoTimeSlot?: string | null }) => void;
}) {
    const [statusFilter, setStatusFilter] = useState("pending");
    // Full-batch requests are superseded by the course-selection purchase flow
    // (see "Pending Approval" tab) — this tab is demo-approval only now, so the
    // type filter is fixed rather than exposed as a toggle.
    const { data, isLoading, mutate } = useSWR(
        token ? [`/admin/student-requests?status=${statusFilter}&type=demo`, token, refreshKey] : null,
        swrFetcher,
    );
    const allRequests: DemoRequest[] = data?.requests || [];
    const pendingCount = allRequests.filter((r) => r.status === "pending").length;
    const [search, setSearch] = useState("");
    const requests = search.trim()
        ? allRequests.filter((r) =>
              `${r.studentName} ${r.studentEmail} ${r.officialName || ""} ${r.officialPhone || ""} ${r.city || ""} ${r.subjects?.join(" ") || ""} ${r.parentName || ""} ${r.parentPhone || ""}`
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
          )
        : allRequests;

    const [rejectingRequest, setRejectingRequest] = useState<DemoRequest | null>(null);
    const [rejecting, setRejecting] = useState(false);
    const handleReject = async () => {
        if (!rejectingRequest) return;
        setRejecting(true);
        try {
            const res = await apiFetch(`/admin/student-requests/${rejectingRequest.id}/reject`, token, { method: "PATCH" });
            if (!res.success) throw new Error(res.error || "Failed to reject request");
            notifications.show({ title: "Rejected", message: `Demo request for ${rejectingRequest.officialName || rejectingRequest.studentName} was declined.`, color: "red" });
            setRejectingRequest(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setRejecting(false);
        }
    };

    return (
        <div>
            <Group justify="space-between" mb="lg" gap="md" wrap="wrap">
                <Group gap="md" wrap="wrap">
                    <SegmentedControl
                        value={statusFilter}
                        onChange={setStatusFilter}
                        data={[
                            { label: "Pending", value: "pending" },
                            { label: "Approved", value: "assigned" },
                            { label: "Rejected", value: "no_match" },
                            { label: "All", value: "all" },
                        ]}
                        color="var(--primary)"
                        radius={radii.md}
                    />
                    <TextInput
                        placeholder="Search by student, parent, city, or subject..."
                        leftSection={<IconSearch size={16} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        w={380}
                    />
                </Group>
                {pendingCount > 0 && <Badge color="var(--warning)" size="lg" radius="xl">{pendingCount} pending</Badge>}
            </Group>
            {isLoading && <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>}
            {!isLoading && requests.length === 0 && (
                <Paper
                    withBorder
                    p="xl"
                    radius={radii.lg}
                    style={{ borderColor: "var(--border)", textAlign: "center", backgroundColor: "var(--surface-card)" }}
                >
                    <Text size="sm" style={{ color: "var(--text-muted)" }}>
                        {search.trim() ? "No demo requests match your search." : "No demo requests found."}
                    </Text>
                </Paper>
            )}
            {!isLoading && requests.length > 0 && (
                <Stack gap="lg">
                    {requests.map((r) => (
                        <div id={`request-${r.id}`} key={r.id}>
                            <DemoRequestCard request={r} onCreateBatch={onCreateBatch} onReject={setRejectingRequest} />
                        </div>
                    ))}
                </Stack>
            )}

            <ConfirmModal
                opened={!!rejectingRequest}
                onClose={() => setRejectingRequest(null)}
                onConfirm={handleReject}
                loading={rejecting}
                danger
                title={`Reject demo request?`}
                message={`This declines the demo request for ${rejectingRequest?.officialName || rejectingRequest?.studentName}. They'll be notified. This cannot be undone from here.`}
                confirmLabel="Reject"
            />
        </div>
    );
}

interface ChangeRequestRow {
    id: string;
    studentName: string;
    studentEmail: string;
    fromSubject: string | null;
    fromGrade: string | null;
    fromBatchName: string | null;
    toBundleName: string | null;
    subject: string;
    preferredSize: "solo" | "duo" | "squad";
    reason: string;
    status: "pending" | "approved" | "rejected";
    createdAt: string;
}

function ChangeRequestsTab({ token, refreshKey }: { token: string; refreshKey: number }) {
    const [statusFilter, setStatusFilter] = useState("pending");
    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/batch-change-requests", token, refreshKey] : null,
        swrFetcher,
    );
    const allRequests: ChangeRequestRow[] = data?.requests || [];
    const statusScoped = statusFilter === "all" ? allRequests : allRequests.filter((r) => r.status === statusFilter);
    const pendingCount = allRequests.filter((r) => r.status === "pending").length;
    const [search, setSearch] = useState("");
    const requests = search.trim()
        ? statusScoped.filter((r) =>
              `${r.studentName} ${r.studentEmail} ${r.fromSubject || ""} ${r.fromBatchName || ""} ${r.toBundleName || ""} ${r.subject}`
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
          )
        : statusScoped;
    const [actingId, setActingId] = useState<string | null>(null);

    const handleReview = async (id: string, status: "approved" | "rejected") => {
        setActingId(id);
        try {
            await apiFetch(`/admin/batch-change-requests/${id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ status }),
            });
            mutate();
        } catch (err) {
            console.error("Failed to review batch change request:", err);
        } finally {
            setActingId(null);
        }
    };

    return (
        <div>
            <Group justify="space-between" mb="lg" gap="md" wrap="wrap">
                <Group gap="md" wrap="wrap">
                    <SegmentedControl
                        value={statusFilter}
                        onChange={setStatusFilter}
                        data={[
                            { label: "Pending", value: "pending" },
                            { label: "Approved", value: "approved" },
                            { label: "Rejected", value: "rejected" },
                            { label: "All", value: "all" },
                        ]}
                        color="var(--primary)"
                        radius={radii.md}
                    />
                    <TextInput
                        placeholder="Search by student, subject, or batch..."
                        leftSection={<IconSearch size={16} />}
                        value={search}
                        onChange={(e) => setSearch(e.currentTarget.value)}
                        w={380}
                    />
                </Group>
                {pendingCount > 0 && <Badge color="var(--warning)" size="lg" radius="xl">{pendingCount} pending</Badge>}
            </Group>
            {isLoading && <div className="flex justify-center items-center min-h-[300px]"><Loader color="blue" /></div>}
            {!isLoading && requests.length === 0 && (
                <Paper
                    withBorder
                    p="xl"
                    radius={radii.lg}
                    style={{ borderColor: "var(--border)", textAlign: "center", backgroundColor: "var(--surface-card)" }}
                >
                    <Text size="sm" style={{ color: "var(--text-muted)" }}>
                        {search.trim() ? "No change requests match your search." : "No batch change requests found."}
                    </Text>
                </Paper>
            )}
            {!isLoading && requests.length > 0 && (
                <Stack gap="md">
                    {requests.map((r) => (
                        <Paper key={r.id} withBorder p="md" radius={radii.lg} style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}>
                            <Group justify="space-between" align="flex-start" wrap="wrap">
                                <div>
                                    <Text fw={700} size="sm">{r.studentName} <Text span c="dimmed" size="xs">({r.studentEmail})</Text></Text>
                                    <Group gap={6} mt={6}>
                                        <Badge variant="light" color="gray" size="sm">
                                            {r.fromSubject ? `${r.fromSubject} - ${r.fromGrade}` : "No current batch"}
                                        </Badge>
                                        <Text size="xs" c="dimmed">→</Text>
                                        <Badge variant="light" color="ocean" size="sm">{r.toBundleName || r.subject}</Badge>
                                        <Badge variant="outline" color="gray" size="sm" tt="capitalize">{r.preferredSize}</Badge>
                                    </Group>
                                    <Text size="xs" c="dimmed" mt={6} fs="italic">&quot;{r.reason}&quot;</Text>
                                    <Text size="xs" c="dimmed" mt={4}>Submitted {new Date(r.createdAt).toLocaleDateString()}</Text>
                                </div>
                                {r.status === "pending" ? (
                                    <Group gap={6}>
                                        <Button size="xs" color="red" variant="light" loading={actingId === r.id} onClick={() => handleReview(r.id, "rejected")}>
                                            Reject
                                        </Button>
                                        <Button size="xs" color="teal" loading={actingId === r.id} onClick={() => handleReview(r.id, "approved")}>
                                            Approve
                                        </Button>
                                    </Group>
                                ) : (
                                    <Badge size="sm" color={r.status === "approved" ? "teal" : "red"} variant="light" tt="capitalize">
                                        {r.status}
                                    </Badge>
                                )}
                            </Group>
                        </Paper>
                    ))}
                </Stack>
            )}
        </div>
    );
}

export default function AdminBatchesPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [modalOpened, setModalOpened] = useState(false);
    const [prefill, setPrefill] = useState<{ studentId?: string; requestId?: string; subjects?: string[]; grade?: string; board?: string; isDemo?: boolean; studentName?: string; demoTimeSlot?: string | null } | undefined>();
    const [activeTab, setActiveTab] = useState<string | null>("batches");
    const [refreshKey, setRefreshKey] = useState(0);
    const [approvingBatch, setApprovingBatch] = useState<Batch | null>(null);
    const [editingBatch, setEditingBatch] = useState<Batch | null>(null);

    // Notification deep-links land here as ?highlight=<requestId>&tab=<tab> —
    // an explicit ?tab= (set by GlobalNavbar's handleNotificationClick, which
    // knows which tab a given request type actually lives on) always wins;
    // ?highlight= alone without a tab falls back to demo-requests, the
    // historical default before change-requests/pending-approval existed.
    const highlightSearchParams = useSearchParams();
    useEffect(() => {
        const tab = highlightSearchParams.get("tab");
        if (tab) {
            setActiveTab(tab);
        } else if (highlightSearchParams.get("highlight")) {
            setActiveTab("demo-requests");
        }
    }, [highlightSearchParams]);
    useHighlightFromQuery("request");

    const openCreateModal = (p?: { studentId: string; requestId?: string; subjects?: string[]; grade?: string; board?: string; isDemo?: boolean; studentName?: string; demoTimeSlot?: string | null }) => {
        setPrefill(p);
        setModalOpened(true);
    };

    const { data: pendingCountData } = useSWR(
        token ? [`/admin/batches?reviewStatus=pending&limit=100`, token, refreshKey] : null,
        swrFetcher,
    );
    const pendingApprovalCount = pendingCountData?.batches?.length ?? 0;

    const { data: renewalCountData } = useSWR(
        token ? [`/admin/batches?reviewStatus=renewal&limit=100`, token, refreshKey] : null,
        swrFetcher,
    );
    const renewalRequestCount = renewalCountData?.batches?.length ?? 0;

    const { data: batchesStatsData } = useSWR(
        token ? ["/admin/batches/stats", token, refreshKey] : null,
        swrFetcher,
    );
    const batchesStats = batchesStatsData?.stats;

    return (
        <PageShell title="Batches" icon={<IconUsers size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[1200px] mx-auto">
                {batchesStats && (
                    <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md" mb="lg">
                        <StatCard label="Active Batches" value={batchesStats.activeBatches} hint="Approved & running" icon={<IconUsersGroup size={20} />} delay={0.05} />
                        <StatCard label="Demo Requests" value={batchesStats.pendingDemoRequests} hint="Pending" icon={<IconUserQuestion size={20} />} delay={0.1} />
                        <StatCard label="Avg Batch Size" value={batchesStats.avgBatchSize} hint="Students per batch" icon={<IconChartBar size={20} />} delay={0.15} />
                        <StatCard label="Full Batches" value={batchesStats.fullBatches} hint="At max capacity" icon={<IconUsers size={20} />} delay={0.2} />
                    </SimpleGrid>
                )}
                <Tabs value={activeTab} onChange={setActiveTab} color="var(--primary)">
                    <Tabs.List mb="lg">
                        <Tabs.Tab value="batches" leftSection={<IconUsers size={16} />}>Batches</Tabs.Tab>
                        <Tabs.Tab value="pending-approval" leftSection={<IconClockHour4 size={16} />}>
                            <Group gap={6} wrap="nowrap">
                                <span>Pending Approval</span>
                                {pendingApprovalCount > 0 && (
                                    <Badge size="sm" circle color="var(--warning)">{pendingApprovalCount}</Badge>
                                )}
                            </Group>
                        </Tabs.Tab>
                        <Tabs.Tab value="renewal-requests" leftSection={<IconRefresh size={16} />}>
                            <Group gap={6} wrap="nowrap">
                                <span>Renewal Requests</span>
                                {renewalRequestCount > 0 && (
                                    <Badge size="sm" circle color="teal">{renewalRequestCount}</Badge>
                                )}
                            </Group>
                        </Tabs.Tab>
                        <Tabs.Tab value="demo-requests" leftSection={<IconUserQuestion size={16} />}>Demo Requests</Tabs.Tab>
                        <Tabs.Tab value="change-requests" leftSection={<IconArrowsExchange size={16} />}>Change Requests</Tabs.Tab>
                        <Tabs.Tab value="evaluation" leftSection={<IconSchool size={16} />}>Evaluation</Tabs.Tab>
                        <Tabs.Tab value="deleted" leftSection={<IconRestore size={16} />}>Deleted</Tabs.Tab>
                    </Tabs.List>

                    <Tabs.Panel value="batches">
                        <BatchesTab token={token} refreshKey={refreshKey} onCreateBatch={() => openCreateModal()} onEditBatch={setEditingBatch} bumpRefresh={() => setRefreshKey((k) => k + 1)} />
                    </Tabs.Panel>
                    <Tabs.Panel value="pending-approval">
                        <PendingApprovalTab token={token} refreshKey={refreshKey} onApprove={setApprovingBatch} bumpRefresh={() => setRefreshKey((k) => k + 1)} />
                    </Tabs.Panel>
                    <Tabs.Panel value="renewal-requests">
                        <RenewalRequestsTab token={token} refreshKey={refreshKey} onApprove={setApprovingBatch} bumpRefresh={() => setRefreshKey((k) => k + 1)} />
                    </Tabs.Panel>
                    <Tabs.Panel value="demo-requests">
                        <DemoRequestsTab token={token} refreshKey={refreshKey} onCreateBatch={openCreateModal} />
                    </Tabs.Panel>
                    <Tabs.Panel value="change-requests">
                        <ChangeRequestsTab token={token} refreshKey={refreshKey} />
                    </Tabs.Panel>
                    <Tabs.Panel value="evaluation">
                        <EvaluationBatchesTab token={token} refreshKey={refreshKey} />
                    </Tabs.Panel>
                    <Tabs.Panel value="deleted">
                        <DeletedBatchesTab token={token} refreshKey={refreshKey} bumpRefresh={() => setRefreshKey((k) => k + 1)} />
                    </Tabs.Panel>
                </Tabs>
            </div>

            <CreateBatchModal
                key={prefill?.studentId || "blank"}
                opened={modalOpened}
                onClose={() => setModalOpened(false)}
                token={token}
                prefill={prefill}
                onCreated={() => {
                    setModalOpened(false);
                    setRefreshKey((k) => k + 1);
                    setActiveTab("batches");
                }}
            />

            <ApproveBatchModal
                key={approvingBatch?.id || "none"}
                opened={!!approvingBatch}
                onClose={() => setApprovingBatch(null)}
                token={token}
                batch={approvingBatch}
                onApproved={() => {
                    setApprovingBatch(null);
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
        </PageShell>
    );
}
