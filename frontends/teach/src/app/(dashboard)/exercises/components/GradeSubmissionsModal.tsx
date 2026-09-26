"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, Textarea } from "@/components/ui/FormFields";
import { Download1, Check } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

interface Submission {
    id: string;
    studentId: string;
    studentName: string;
    fileName: string;
    fileUrl: string;
    submittedAt: string;
    score: number | null;
    feedback: string | null;
    gradedAt: string | null;
}

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export function GradeSubmissionsModal({
    homeworkId,
    token,
    onClose,
    onGraded,
}: {
    homeworkId: string;
    token: string;
    onClose: () => void;
    onGraded: () => void;
}) {
    const notifications = useNotifications();
    const { colorScheme } = useMantineColorScheme();
    const tColors = colorScheme === "dark" ? colors.dark : colors;

    const { data, mutate } = useSWR(
        [`/teacher/homework/${homeworkId}/submissions`, token],
        swrFetcher,
    );
    const submissions: Submission[] = data?.submissions || [];
    const title = data?.homework?.title || "Assignment";

    const [drafts, setDrafts] = useState<Record<string, { score: string; feedback: string }>>({});
    const [saving, setSaving] = useState<string | null>(null);

    useEffect(() => {
        if (!submissions.length) return;
        setDrafts((prev) => {
            const next = { ...prev };
            for (const s of submissions) {
                if (!next[s.id]) {
                    next[s.id] = { score: s.score !== null ? String(s.score) : "", feedback: s.feedback || "" };
                }
            }
            return next;
        });
    }, [submissions]);

    const handleGrade = async (submissionId: string) => {
        const draft = drafts[submissionId];
        if (!draft || draft.score.trim() === "" || Number.isNaN(Number(draft.score))) {
            notifications.show({ title: "Missing score", message: "Enter a numeric score first.", color: "gray" });
            return;
        }
        setSaving(submissionId);
        try {
            const res = await apiFetch(`/teacher/homework/submissions/${submissionId}/grade`, token, {
                method: "PATCH",
                body: JSON.stringify({ score: Number(draft.score), feedback: draft.feedback.trim() || undefined }),
            });
            if (!res.success) throw new Error(res.error || "Failed to grade submission");
            notifications.show({ title: "Graded", message: "Score saved and the student notified.", color: "teal" });
            mutate();
            onGraded();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(null);
        }
    };

    return (
        <Modal opened onClose={onClose} title={<span className="font-bold">Grade: {title}</span>} size="lg">
            <div className="flex flex-col">
                <p className="pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{submissions.length} {submissions.length === 1 ? "submission" : "submissions"} · {submissions.filter((x) => x.gradedAt).length} graded</p>
                {submissions.length === 0 ? (
                    <p className="text-sm italic" style={{ color: tColors.textMuted }}>No submissions yet.</p>
                ) : (
                    submissions.map((s) => (
                        <div key={s.id} className="py-4 border-t" style={{ borderColor: tColors.border }}>
                            <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
                                <div>
                                    <p className="text-sm font-bold">{s.studentName}</p>
                                    <p className="text-xs" style={{ color: tColors.textMuted }}>
                                        Submitted {new Date(s.submittedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                    </p>
                                </div>
                                <a
                                    href={s.fileUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-[#11224E] hover:border-[#11224E] [&>span]:truncate"
                                >
                                    <Download1 size={13} className="shrink-0" /> <span>{s.fileName}</span>
                                </a>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-[110px_1fr] sm:items-start">
                                <TextInput
                                    label="Score"
                                    placeholder="0-100"
                                    value={drafts[s.id]?.score ?? ""}
                                    onChange={(v) => setDrafts((d) => ({ ...d, [s.id]: { ...d[s.id], score: v, feedback: d[s.id]?.feedback ?? "" } }))}
                                />
                                <Textarea
                                    label="Feedback (optional)"
                                    placeholder="Comments for the student"
                                    value={drafts[s.id]?.feedback ?? ""}
                                    onChange={(v) => setDrafts((d) => ({ ...d, [s.id]: { ...d[s.id], feedback: v, score: d[s.id]?.score ?? "" } }))}
                                    minRows={2}
                                />
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-3">
                                <p className="text-xs font-medium" style={{ color: colors.success }}>
                                    {s.gradedAt
                                        ? `Graded ${s.score} · ${new Date(s.gradedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
                                        : ""}
                                </p>
                                <Button
                                    size="xs"
                                    leftSection={<Check size={14} />}
                                    loading={saving === s.id}
                                    onClick={() => handleGrade(s.id)}
                                >
                                    {s.gradedAt ? "Update" : "Save grade"}
                                </Button>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </Modal>
    );
}
