"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Select, DateInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { Video, Play, UserMultiple1, Filter, Trash1 } from "@tailgrids/icons";
import { apiFetch, rewriteAssetUrl } from "@/lib/portal";
import { useAdmin } from "@/modules/admin/AdminContext";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import RecordingsArchive from "@/components/replayer/RecordingsArchive";
import { shortId } from "@/lib/shortId";

const PAGE_SIZE = 12;

export default function AdminRecordingsPage() {
    const router = useRouter();
    const notifications = useNotifications();
    // Was calling supabase.getSession() directly instead of the
    // AdminContext session every other admin page uses - that raw session
    // skips the activate-portal/admin-verification flow AdminProvider does
    // before a page is allowed to render, so this loader could spin forever
    // if the raw Supabase session existed but wasn't actually admin-activated yet.
    const { session } = useAdmin();

    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [teacherFilter, setTeacherFilter] = useState<string | null>(null);
    const [dateFrom, setDateFrom] = useState<Date | null>(null);
    const [dateTo, setDateTo] = useState<Date | null>(null);
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    const { data: recordings = [], isLoading, mutate: mutateRecordings } = useSWR(
        session ? ["/teacher/recordings", session.access_token] : null,
        async ([_, token]) => {
            const data = await apiFetch("/teacher/recordings", token);
            if (!data.success)
                throw new Error(data.error || "Failed to fetch recordings");
            return data.recordings.map((c: any) => ({
                ...c,
                recordingUrl: rewriteAssetUrl(c.recordingUrl),
            }));
        },
    );

    const [deleteTarget, setDeleteTarget] = useState<{ classId: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleDeleteRecording = async () => {
        if (!deleteTarget || !session) return;
        setDeleting(true);
        try {
            await apiFetch(`/admin/recordings/${deleteTarget.classId}`, session.access_token, { method: "DELETE" });
            notifications.show({ title: "Recording deleted", message: "Recording assets have been removed.", color: "green" });
            mutateRecordings((current: any[] = []) => current.filter((r) => (r.classId || r.id) !== deleteTarget.classId), false);
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
            setDeleteTarget(null);
        }
    };

    const subjectOptions = useMemo(
        () => Array.from(new Set(recordings.map((r: any) => r.subject).filter(Boolean))).map((s) => ({ value: s as string, label: s as string })),
        [recordings],
    );
    const teacherOptions = useMemo(
        () => Array.from(new Set(recordings.map((r: any) => r.teacherName).filter(Boolean))).map((t) => ({ value: t as string, label: t as string })),
        [recordings],
    );

    const filtered = useMemo(() => {
        return recordings.filter((r: any) => {
            if (subjectFilter && r.subject !== subjectFilter) return false;
            if (teacherFilter && r.teacherName !== teacherFilter) return false;
            if (dateFrom && new Date(r.scheduledFor) < dateFrom) return false;
            // dateTo is midnight of the picked end date (date-only picker) -
            // comparing raw meant any recording later that same day (essentially
            // all of them) was wrongly excluded. Extend to the end of that day.
            if (dateTo) {
                const endOfDay = new Date(dateTo);
                endOfDay.setHours(23, 59, 59, 999);
                if (new Date(r.scheduledFor) > endOfDay) return false;
            }
            return true;
        });
    }, [recordings, subjectFilter, teacherFilter, dateFrom, dateTo]);

    const visible = filtered.slice(0, visibleCount);

    const filterActions = recordings.length > 0 ? (
        <div className="flex items-center gap-2.5 flex-wrap">
            <Select
                placeholder="Subject: All"
                data={subjectOptions}
                value={subjectFilter}
                onChange={(v) => { setSubjectFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                className="w-[150px]"
            />
            <Select
                placeholder="Teacher: All"
                data={teacherOptions}
                value={teacherFilter}
                onChange={(v) => { setTeacherFilter(v); setVisibleCount(PAGE_SIZE); }}
                clearable
                className="w-[150px]"
            />
            <DateInput
                placeholder="From"
                value={dateFrom}
                onChange={(v) => { setDateFrom(v); setVisibleCount(PAGE_SIZE); }}
                className="w-[130px]"
            />
            <DateInput
                placeholder="To"
                value={dateTo}
                onChange={(v) => { setDateTo(v); setVisibleCount(PAGE_SIZE); }}
                className="w-[130px]"
            />
            <Button
                leftSection={<Filter size={14} />}
                size="sm"
                onClick={() => setVisibleCount(PAGE_SIZE)}
            >
                Apply
            </Button>
        </div>
    ) : undefined;

    if (isLoading || !session) {
        return (
            <div className="w-full">
                <div className="flex justify-center items-center min-h-[400px]">
                    <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                </div>
            </div>
        );
    }

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                {filterActions && <div className="mb-5">{filterActions}</div>}
                {filtered.length === 0 ? (
                    <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] p-12 rounded-xl text-center items-center justify-center min-h-[400px]">
                        <Video
                            size={48}
                            className="text-[var(--text-muted)] opacity-50 mb-4"
                        />
                        <h3 className="text-xl font-semibold mb-2 text-[var(--text-primary)]">
                            No recordings found
                        </h3>
                        <p className="text-[var(--text-muted)] max-w-md">
                            {recordings.length === 0
                                ? "No class recording videos are available at this time."
                                : "No recordings match the selected filters."}
                        </p>
                    </div>
                ) : (
                    <>
                        <RecordingsArchive
                            items={visible.map((rec: any) => ({
                                id: rec.classId || rec.id,
                                title: rec.subject ? `${rec.subject} - ${rec.grade}` : rec.batchName,
                                subtitle: [rec.batchName, rec.teacherName].filter(Boolean).join(" · ") || undefined,
                                date: new Date(rec.scheduledFor).toISOString(),
                                startAt: rec.recordingStartedAt,
                                endAt: rec.endedAt,
                                durationMin: rec.duration,
                                meta: (() => { const n = rec.totalEnrolled ?? rec.attendedCount ?? 0; return `${n} student${n === 1 ? "" : "s"}`; })(),
                                        actions: (
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget({ classId: rec.classId || rec.id })}
                                                title="Delete recording"
                                                aria-label="Delete recording"
                                                className="flex items-center justify-center w-9 h-9 rounded-lg text-red-600 hover:bg-red-50 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                                            >
                                                <Trash1 size={14} />
                                            </button>
                                        ),
                            }))}
                            onOpen={(item) => router.push(`/recordings/${item.id}`)}
                        />
                        
                        {visibleCount < filtered.length && (
                            <div className="flex justify-center mt-6">
                                <Button
                                    variant="outline"
                                    onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                                >
                                    Load {Math.min(PAGE_SIZE, filtered.length - visibleCount)} More Recordings
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>

            <ConfirmModal
                opened={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDeleteRecording}
                loading={deleting}
                danger
                title="Delete this recording?"
                message="This permanently removes the video/audio assets from storage and cannot be undone. Chat and whiteboard history are kept."
                confirmLabel="Delete Recording"
            />
        </div>
    );
}
