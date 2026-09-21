"use client";

import { useState } from "react";
import useSWR from "swr";
import { StarIcon as StarSolid, StarFat as StarOutline, Message1 as IconFeedback } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea, Switch } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PendingClass {
    id: string;
    title: string;
    scheduledFor: string;
    teacherName: string | null;
}

interface FeedbackHistoryItem {
    id: string;
    classTitle: string;
    teacherName: string | null;
    clarityRating: number;
    paceRating: number;
    doubtResolutionRating: number;
    engagementRating: number;
    comment: string | null;
    createdAt: string;
}

const RUBRIC_KEYS = [
    { key: "clarityRating", label: "Clarity of teaching" },
    { key: "paceRating", label: "Pace of the class" },
    { key: "doubtResolutionRating", label: "Doubt resolution" },
    { key: "engagementRating", label: "Engagement" },
] as const;

function StarRow({ value, onChange }: { value: number; onChange: (v: number) => void }) {
    return (
        <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => onChange(n)} className="text-[#F87B1B]">
                    {n <= value ? <StarSolid size={20} /> : <StarOutline size={20} />}
                </button>
            ))}
        </div>
    );
}

function RatingForm({ cls, token, onSubmitted }: { cls: PendingClass; token: string; onSubmitted: () => void }) {
    const notifications = useNotifications();
    const [ratings, setRatings] = useState<Record<string, number>>({ clarityRating: 0, paceRating: 0, doubtResolutionRating: 0, engagementRating: 0 });
    const [comment, setComment] = useState("");
    const [anonymous, setAnonymous] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const submit = async () => {
        if (Object.values(ratings).some((r) => r === 0)) {
            notifications.show({ title: "Incomplete", message: "Rate all 4 criteria before submitting.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            const res = await apiFetch("/student/feedback", token, {
                method: "POST",
                body: JSON.stringify({ classId: cls.id, ...ratings, comment: comment.trim() || null, isAnonymous: anonymous }),
            });
            if (!res.success) throw new Error(res.error || "Failed to submit feedback");
            notifications.show({ title: "Thanks!", message: "Your feedback was recorded.", color: "teal" });
            onSubmitted();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="rounded-2xl border p-4 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex flex-col gap-3">
            <div>
                <p className="font-bold text-sm text-slate-900 dark:text-white">{cls.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                    {cls.teacherName ? `${cls.teacherName} · ` : ""}
                    {new Date(cls.scheduledFor).toLocaleDateString([], { day: "2-digit", month: "short" })}
                </p>
            </div>
            {RUBRIC_KEYS.map((r) => (
                <div key={r.key} className="flex items-center justify-between">
                    <span className="text-sm text-slate-700 dark:text-slate-300">{r.label}</span>
                    <StarRow value={ratings[r.key]} onChange={(v) => setRatings((prev) => ({ ...prev, [r.key]: v }))} />
                </div>
            ))}
            <Textarea label="Comments (optional)" minRows={2} value={comment} onChange={setComment} placeholder="Anything else you'd like to share?" />
            <Switch label="Submit anonymously" checked={anonymous} onChange={setAnonymous} />
            <div className="flex justify-end">
                <Button size="sm" loading={submitting} onClick={submit}>Submit Feedback</Button>
            </div>
        </div>
    );
}

export default function FeedbackPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/feedback/queue", token] : null, swrFetcher);
    const pending: PendingClass[] = data?.pending || [];
    const history: FeedbackHistoryItem[] = data?.history || [];

    const byTeacher = (() => {
        const map = new Map<string, { total: number; count: number }>();
        for (const h of history) {
            const key = h.teacherName || "Unknown";
            const avg = (h.clarityRating + h.paceRating + h.doubtResolutionRating + h.engagementRating) / 4;
            const cur = map.get(key) || { total: 0, count: 0 };
            cur.total += avg;
            cur.count += 1;
            map.set(key, cur);
        }
        return Array.from(map.entries())
            .map(([teacher, v]) => ({ teacher, avg: v.total / v.count, count: v.count }))
            .sort((a, b) => b.avg - a.avg);
    })();

    return (
        <PageShell>
            <div className="p-6 w-full flex flex-col gap-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        <div className="lg:col-span-8 flex flex-col gap-6">
                            <div>
                                <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Pending review ({pending.length})</p>
                                {pending.length === 0 ? (
                                    <EmptyState icon={<IconFeedback size={26} />} title="All caught up" description="No completed classes are waiting for your feedback." />
                                ) : (
                                    <div className="flex flex-col gap-3">
                                        {pending.map((c) => <RatingForm key={c.id} cls={c} token={token} onSubmitted={() => mutate()} />)}
                                    </div>
                                )}
                            </div>

                            {history.length > 0 && (
                                <div>
                                    <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Submitted feedback</p>
                                    <div className="flex flex-col gap-2">
                                        {history.map((h) => {
                                            const avg = ((h.clarityRating + h.paceRating + h.doubtResolutionRating + h.engagementRating) / 4).toFixed(1);
                                            return (
                                                <div key={h.id} className="rounded-xl border p-3 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{h.classTitle}</p>
                                                        <p className="text-xs text-slate-500">{new Date(h.createdAt).toLocaleDateString([], { day: "2-digit", month: "short" })}</p>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0 text-[#F87B1B] font-bold text-sm">
                                                        <StarSolid size={15} /> {avg}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {byTeacher.length > 0 && (
                            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                                <p className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Your ratings by teacher</p>
                                <div className="flex flex-col gap-3">
                                    {byTeacher.map((t) => (
                                        <div key={t.teacher} className="flex items-center justify-between text-sm">
                                            <div className="min-w-0">
                                                <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{t.teacher}</p>
                                                <p className="text-xs text-slate-500">{t.count} class{t.count !== 1 ? "es" : ""} rated</p>
                                            </div>
                                            <div className="flex items-center gap-1 shrink-0 text-[#F87B1B] font-bold">
                                                <StarSolid size={14} /> {t.avg.toFixed(1)}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </PageShell>
    );
}
