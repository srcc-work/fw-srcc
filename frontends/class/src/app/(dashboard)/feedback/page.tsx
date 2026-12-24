"use client";

import { useScreen } from "@/hooks/useScreen";
import { Paged } from "@/components/ui/Pager";
import { useState } from "react";
import useSWR from "swr";
import { StarIcon as StarSolid, StarFat as StarOutline, Message1 as IconFeedback } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea, Switch } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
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

const shortDate = (iso: string) => new Date(iso).toLocaleDateString([], { day: "2-digit", month: "short" });
const avgOf = (h: FeedbackHistoryItem) => (h.clarityRating + h.paceRating + h.doubtResolutionRating + h.engagementRating) / 4;

function StarRow({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
    return (
        <div role="radiogroup" aria-label={label} className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
                <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={n === value}
                    aria-label={`${n} of 5`}
                    onClick={() => onChange(n)}
                    className="text-[#F87B1B]"
                >
                    {n <= value ? <StarSolid size={22} /> : <StarOutline size={22} />}
                </button>
            ))}
        </div>
    );
}

/** Rubric form, rendered inside the rating sheet for one class. */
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
        <div className="flex flex-col gap-5">
            <div>
                <p className="text-base font-semibold text-[#11224E] dark:text-white">{cls.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                    {[cls.teacherName, shortDate(cls.scheduledFor)].filter(Boolean).join(" · ")}
                </p>
            </div>
            <ul className="divide-y divide-slate-100 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {RUBRIC_KEYS.map((r) => (
                    <li key={r.key} className="flex items-center justify-between gap-3 py-3">
                        <span className="text-sm text-slate-700 dark:text-slate-300">{r.label}</span>
                        <StarRow label={r.label} value={ratings[r.key]} onChange={(v) => setRatings((prev) => ({ ...prev, [r.key]: v }))} />
                    </li>
                ))}
            </ul>
            <Textarea label="Comments (optional)" minRows={3} value={comment} onChange={setComment} placeholder="Anything else you would like to share?" />
            <Switch label="Submit anonymously" checked={anonymous} onChange={setAnonymous} />
            <div className="screen-actions">
                <Button loading={submitting} onClick={submit}>Submit feedback</Button>
            </div>
        </div>
    );
}

function SectionHeading({ children, count }: { children: React.ReactNode; count?: number }) {
    return (
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">
            {children}
            {count !== undefined && <span className="ml-1 font-normal text-slate-400">{count}</span>}
        </h2>
    );
}

export default function FeedbackPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/feedback/queue", token] : null, swrFetcher);
    const pending: PendingClass[] = data?.pending || [];
    const history: FeedbackHistoryItem[] = data?.history || [];
    const [rating, setRating] = useScreen<PendingClass | null>("rate", null);

    const byTeacher = (() => {
        const map = new Map<string, { total: number; count: number }>();
        for (const h of history) {
            const key = h.teacherName || "Unknown";
            const cur = map.get(key) || { total: 0, count: 0 };
            cur.total += avgOf(h);
            cur.count += 1;
            map.set(key, cur);
        }
        return Array.from(map.entries())
            .map(([teacher, v]) => ({ teacher, avg: v.total / v.count, count: v.count }))
            .sort((a, b) => b.avg - a.avg);
    })();

    return (
        <PageShell>
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 p-4 sm:p-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8">
                        <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                    </div>
                ) : (
                    <>
                        <section>
                            <SectionHeading count={pending.length}>Waiting for your rating</SectionHeading>
                            {pending.length === 0 ? (
                                <EmptyState icon={<IconFeedback size={26} />} title="All caught up" description="No completed classes are waiting for your feedback." />
                            ) : (
                                <Paged rows={pending} size={8}>{(pending) => (
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                    {pending.map((c) => (
                                        <li key={c.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{c.title}</p>
                                                <p className="text-xs text-slate-500">
                                                    {[c.teacherName, shortDate(c.scheduledFor)].filter(Boolean).join(" · ")}
                                                </p>
                                            </div>
                                            <Button size="xs" onClick={() => setRating(c)}>Rate class</Button>
                                        </li>
                                    ))}
                                </ul>
                                )}</Paged>
                            )}
                        </section>

                        {byTeacher.length > 0 && (
                            <section>
                                <SectionHeading>Your ratings by teacher</SectionHeading>
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                    {byTeacher.map((t) => (
                                        <li key={t.teacher} className="grid grid-cols-[1fr_8rem_3rem] items-center gap-4 px-5 py-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{t.teacher}</p>
                                                <p className="text-xs text-slate-500">{t.count} class{t.count !== 1 ? "es" : ""} rated</p>
                                            </div>
                                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                                <div className="h-full rounded-full bg-[#F87B1B]" style={{ width: `${(t.avg / 5) * 100}%` }} />
                                            </div>
                                            <p className="text-right text-sm font-bold tabular-nums text-[#11224E] dark:text-white">{t.avg.toFixed(1)}</p>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {history.length > 0 && (
                            <section>
                                <SectionHeading count={history.length}>Submitted</SectionHeading>
                                <Paged rows={history} size={8}>{(history) => (
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                                    {history.map((h) => (
                                        <li key={h.id} className="grid grid-cols-[4rem_1fr_3rem] items-center gap-4 px-5 py-3">
                                            <span className="text-xs tabular-nums text-slate-400">{shortDate(h.createdAt)}</span>
                                            <div className="min-w-0">
                                                <p className="truncate text-sm text-slate-900 dark:text-white">{h.classTitle}</p>
                                                {h.comment && <p className="truncate text-xs text-slate-500">{h.comment}</p>}
                                            </div>
                                            <p className="text-right text-sm font-bold tabular-nums text-[#11224E] dark:text-white">{avgOf(h).toFixed(1)}</p>
                                        </li>
                                    ))}
                                </ul>
                                )}</Paged>
                            </section>
                        )}
                    </>
                )}
            </div>

            <Modal opened={!!rating} onClose={() => setRating(null)} title="Rate this class" size="md">
                {rating && (
                    <RatingForm
                        key={rating.id}
                        cls={rating}
                        token={token}
                        onSubmitted={() => {
                            setRating(null);
                            mutate();
                        }}
                    />
                )}
            </Modal>
        </PageShell>
    );
}
