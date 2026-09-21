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
import { RecordingThumb } from "@/components/ui/RecordingThumb";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { shortId } from "@/lib/shortId";
import { resolveChartColor } from "@/lib/chartColors";

const ACCENT_COLORS = ["ocean", "cyan"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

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
        <div className="flex items-center gap-2.5 flex-nowrap">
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
                        {/* Vertical management list, not a card grid - admin scans a platform-wide
                            feed of recordings, a dense row list beats a tile wall for that job. */}
                        <div className="flex flex-col gap-3">
                            {visible.map((rec: any) => {
                                const accent = accentForSubject(rec.subject || rec.batchName);
                                return (
                                    <div
                                        key={rec.id}
                                        className="flex gap-4 bg-[var(--surface-card)] border border-[var(--border)] hover:border-[#F87B1B]/40 hover:shadow-md transition-all p-3.5 rounded-xl shadow-sm"
                                    >
                                        <button
                                            onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                            className="relative w-32 sm:w-40 h-24 rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                                        >
                                            <RecordingThumb accent={accent} seed={rec.id} />
                                            <span
                                                className="relative inline-flex items-center justify-center w-9 h-9 rounded-full shadow-lg text-white"
                                                style={{ backgroundColor: resolveChartColor(`${accent}.6`) }}
                                            >
                                                <Play size={16} />
                                            </span>
                                            <span className="absolute bottom-1.5 right-1.5 text-[10px] font-bold text-white bg-black/80 rounded px-1.5 py-0.5">
                                                {rec.duration} min
                                            </span>
                                        </button>

                                        <div className="flex-1 min-w-0 flex flex-col">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 mb-1">
                                                        <span
                                                            className="text-[10px] font-bold px-1.5 py-0.5 rounded text-white"
                                                            style={{ backgroundColor: resolveChartColor(`${accent}.6`) }}
                                                        >
                                                            {rec.subject || rec.batchName}
                                                        </span>
                                                        <span className="text-[11px] text-slate-400">
                                                            {new Date(rec.scheduledFor).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                                                        </span>
                                                    </div>
                                                    <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                                                        {rec.subject ? `${rec.subject} - ${rec.grade}` : rec.batchName}
                                                    </h3>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                        <span
                                                            className="inline-flex items-center justify-center w-[16px] h-[16px] rounded-full text-white text-[8px] font-semibold shrink-0"
                                                            style={{ backgroundColor: resolveChartColor(`${accent}.6`) }}
                                                        >
                                                            {rec.teacherName?.[0]?.toUpperCase()}
                                                        </span>
                                                        <span className="text-xs text-slate-500 truncate">{rec.teacherName}</span>
                                                        {rec.teacherId && (
                                                            <span className="text-[10px] font-mono rounded-full px-1.5 py-0.5 border border-slate-300 text-slate-500 shrink-0">
                                                                {shortId(rec.teacherId)}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <Button
                                                        onClick={() => router.push(`/recordings/${rec.classId || rec.id}`)}
                                                        variant="outline"
                                                        size="xs"
                                                        leftSection={<Play size={13} />}
                                                    >
                                                        Watch
                                                    </Button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteTarget({ classId: rec.classId || rec.id })}
                                                        title="Delete recording"
                                                        className="flex items-center justify-center w-8 h-8 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                                                    >
                                                        <Trash1 size={14} />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="mt-auto pt-2 flex items-center gap-3 text-[11px] text-slate-500">
                                                {rec.recordingStartedAt && rec.endedAt && (
                                                    <span>
                                                        {new Date(rec.recordingStartedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                        {" – "}
                                                        {new Date(rec.endedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                                                    </span>
                                                )}
                                                <span className="flex items-center gap-1">
                                                    <UserMultiple1 size={12} />
                                                    {rec.totalEnrolled ?? rec.attendedCount ?? 0} students
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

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
