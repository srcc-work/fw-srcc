"use client";

import { useState, useEffect, useRef } from "react";
import { ChevronLeft, Pencil1, Play, Eye, ErrorCircle1, FileText, CheckCircle1, InfoTriangle, Check } from "@tailgrids/icons";
import { TrendUp2 } from "@tailgrids/icons";
import { Spinner } from "@/components/icons/ClassroomIcons";
import { motion, AnimatePresence } from "motion/react";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useNotifications } from "@/lib/toast";
const Save = (p: any) => <Check {...p} />;
const Edit2 = (p: any) => <Pencil1 {...p} />;
const PlayCircle = (p: any) => <Play {...p} />;
const AlertCircle = (p: any) => <ErrorCircle1 {...p} />;
const CheckCircle2 = (p: any) => <CheckCircle1 {...p} />;
const TrendingUp = (p: any) => <TrendUp2 {...p} />;
const AlertTriangle = (p: any) => <InfoTriangle {...p} />;
import { apiFetch } from "@/lib/portal";
import { Button } from "@/components/ui/Button";
import { Download1 as IconDownload, Trash1 as IconTrash, Plus as IconPlus, Gallery as IconPhotoPlus, Close as IconX } from "@tailgrids/icons";
import { StatCard } from "@/components/ui/StatCard";
import { handleCleanPaste } from "@/lib/pasteClean";

// Mantine color-name -> hex, used by the local Badge helper below.
const COLOR_HEX: Record<string, string> = {
    ocean: "#11224E",
    cyan: "#F87B1B",
    teal: "#059669",
    grape: "#11224E",
    orange: "#F87B1B",
    gray: "#64748B",
};

function Badge({ children, color, size = "sm" }: { children: React.ReactNode; color: string; size?: "sm" | "xs" }) {
    const hex = COLOR_HEX[color] || color;
    return (
        <span
            className={`inline-flex items-center rounded-full font-medium ${size === "xs" ? "text-[10px] px-2 py-0.5" : "text-xs px-2.5 py-1"}`}
            style={{ backgroundColor: hex, color: "#FFFFFF" }}
        >
            {children}
        </span>
    );
}

const ACCENT_COLORS = ["ocean", "cyan"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

const TYPE_META: Record<string, { label: string; color: string }> = {
    mcq: { label: "MCQ", color: "ocean" },
    short_answer: { label: "Short Answer", color: "orange" },
    true_false: { label: "True/False", color: "grape" },
    fill_blank: { label: "Fill in the Blank", color: "teal" },
};

const QUESTION_TYPES = [
    { label: "MCQ", value: "mcq" },
    { label: "Short Answer", value: "short_answer" },
    { label: "True/False", value: "true_false" },
    { label: "Fill in the Blank", value: "fill_blank" },
];

const EVENT_TYPE_LABELS: Record<string, string> = {
    TAB_SWITCH: "Switched tabs / minimized window",
    BLUR: "Window lost focus",
    COPY_PASTE: "Clipboard operation attempted",
    KEYBOARD_SHORTCUT: "Blocked keyboard shortcut used",
    FULLSCREEN_EXIT: "Exited fullscreen mode",
    DEVTOOLS_DETECTED: "Developer tools panel detected",
    DEVTOOLS_SHORTCUT: "Developer tools shortcut attempted",
};

// datetime-local inputs need "YYYY-MM-DDTHH:mm" in the viewer's own local
// time - new Date(iso) + toISOString() would silently shift the displayed
// time to UTC, so this reads local getters off the parsed Date instead.
function toDatetimeLocal(value: string | null | undefined): string {
    if (!value) return "";
    const d = new Date(value);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function downloadResultsCsv(exam: any, submissions: any[]) {
    const header = ["Student", "Score", "Max Score", "Status", "Flags"];
    const rows = submissions.map((s: any) => [
        `"${(s.studentName || "").replace(/"/g, '""')}"`,
        s.status === "IN_PROGRESS" ? "" : s.score,
        s.maxScore,
        s.status,
        s.strikes || 0,
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(exam.title || "exercise").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-results.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

import useSWR from "swr";

const swrFetcher = async ([url, token]: [string, string]) => {
    const res = await apiFetch(url, token);
    if (!res.success) throw new Error(res.error || "Failed to fetch");
    return res;
};

export default function ExamDetails({
    examId,
    session,
    onBack,
}: {
    examId: string;
    session: any;
    onBack: () => void;
}) {
    const notifications = useNotifications();
    const confirm = useConfirm();
    const [loadingSubmissionId, setLoadingSubmissionId] = useState<
        string | null
    >(null);
    const [saving, setSaving] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState<any>(null);
    const [selectedSubmission, setSelectedSubmission] = useState<any>(null);
    const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
    const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

    // Exam + this exam's submissions in one call - used to be a full
    // teacher-wide submissions fetch filtered client-side down to one examId.
    const {
        data: examData,
        error: examError,
        mutate: mutateExam,
    } = useSWR(
        session ? [`/teacher/exams/${examId}/details`, session.access_token] : null,
        swrFetcher,
    );

    const loading = !examData && !examError;

    const exam = examData?.exam;

    const submissions = (examData?.submissions || [])
        .reduce((acc: any[], current: any) => {
            const existing = acc.find((s) => s.studentId === current.studentId);
            if (!existing) {
                acc.push(current);
            } else {
                if (
                    (current.status === "SUBMITTED" ||
                        current.status === "COMPLETED") &&
                    existing.status === "IN_PROGRESS"
                ) {
                    acc[acc.indexOf(existing)] = current;
                } else if (
                    (current.status === "SUBMITTED" ||
                        current.status === "COMPLETED") &&
                    (existing.status === "SUBMITTED" ||
                        existing.status === "COMPLETED")
                ) {
                    if ((current.score || 0) > (existing.score || 0)) {
                        acc[acc.indexOf(existing)] = current;
                    }
                }
            }
            return acc;
        }, [])
        .sort((a: any, b: any) => (b.score || 0) - (a.score || 0));

    useEffect(() => {
        // A background refresh must not replace questions that are being edited.
        if (examData?.exam && !isEditing) setEditData(examData.exam);
    }, [examData, isEditing]);

    if (examError)
        return (
            <div className="text-red-600 font-bold p-10">
                Error loading exam: {examError.message}
            </div>
        );
    if (!exam && !loading)
        return <div className="p-10 font-bold">Exam not found.</div>;

    const handleViewSubmission = async (sub: any) => {
        setLoadingSubmissionId(sub.id);
        try {
            const res = await apiFetch(
                `/submissions/${sub.id}`,
                session.access_token,
            );
            if (res.success && res.submission) {
                setSelectedSubmission(res.submission);
            } else {
                notifications.show({ title: "Error", message: "Unable to load complete submission details.", color: "red" });
            }
        } catch (err) {
            console.error(err);
            notifications.show({ title: "Error", message: "Error loading submission details.", color: "red" });
        } finally {
            setLoadingSubmissionId(null);
        }
    };

    const cleanPayload = (data: any) => {
        const allowedKeys = [
            "title",
            "description",
            "maxScore",
            "startTime",
            "endTime",
            "durationMinutes",
            "category",
            "status",
            "questions",
        ];
        const cleaned: any = {};
        Object.keys(data).forEach((key) => {
            if (
                allowedKeys.includes(key) &&
                data[key] !== null &&
                data[key] !== undefined
            ) {
                cleaned[key] = data[key];
            }
        });

        // Ensure numeric fields are numbers
        if (cleaned.maxScore !== undefined)
            cleaned.maxScore = Number(cleaned.maxScore);
        if (cleaned.durationMinutes !== undefined)
            cleaned.durationMinutes = Number(cleaned.durationMinutes);
        if (cleaned.questions && Array.isArray(cleaned.questions)) {
            cleaned.questions = cleaned.questions.map((q: any) => ({
                ...q,
                qId: Number(q.qId),
            }));
        }

        return cleaned;
    };

    const updateQuestion = (idx: number, patch: any) => {
        const qs = [...(editData.questions || [])];
        qs[idx] = { ...qs[idx], ...patch };
        setEditData({ ...editData, questions: qs });
    };

    const setQuestionType = (idx: number, type: string) => {
        if (type === "true_false") {
            updateQuestion(idx, {
                type,
                options: ["True", "False"],
                correctAnswer: "",
            });
        } else if (type === "short_answer" || type === "fill_blank") {
            updateQuestion(idx, { type, options: [], correctAnswer: "" });
        } else {
            updateQuestion(idx, {
                type,
                options: ["", "", "", ""],
                correctAnswer: "",
            });
        }
    };

    // Same 3-step signed-URL flow as exercises/page.tsx's handleUploadQuestionImage
    // (upload URL -> PUT to storage -> stable public URL back into the question).
    const handleImageSelect = async (idx: number, file: File | undefined) => {
        if (!file) return;
        setUploadingIdx(idx);
        try {
            const urlData = await apiFetch("/teacher/exams/upload-image-url", session.access_token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
            const uploadRes = await fetch(urlData.signedUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload image");
            updateQuestion(idx, { imageUrl: urlData.publicUrl });
        } catch (err: any) {
            notifications.show({
                title: "Upload failed",
                message: err?.message || "Couldn't upload the image. Try again.",
                color: "red",
            });
        } finally {
            setUploadingIdx(null);
        }
    };

    const addQuestion = () => {
        const qs = [...(editData.questions || [])];
        qs.push({
            qId: qs.length
                ? Math.max(...qs.map((q: any) => q.qId || 0)) + 1
                : 1,
            text: "",
            type: "mcq",
            points: 5,
            options: ["", "", "", ""],
            correctAnswer: "",
        });
        setEditData({ ...editData, questions: qs });
    };

    const removeQuestion = (idx: number) => {
        setEditData({
            ...editData,
            questions: (editData.questions || []).filter(
                (_: any, i: number) => i !== idx,
            ),
        });
    };

    const handleSave = async () => {
        for (const q of editData.questions || []) {
            const hasText = q.text && q.text.trim().length > 0;
            const hasImage = !!q.imageUrl;
            if (!hasText && !hasImage) {
                notifications.show({ title: "Validation", message: "Each question needs either text or an image.", color: "yellow" });
                return;
            }
            const type = q.type || "mcq";
            if (type !== "short_answer" && (!q.correctAnswer || !String(q.correctAnswer).trim())) {
                notifications.show({ title: "Validation", message: "Each question needs a correct answer.", color: "yellow" });
                return;
            }
        }
        try {
            const res = await apiFetch(
                `/teacher/exams/${examId}`,
                session.access_token,
                {
                    method: "PUT",
                    body: JSON.stringify(cleanPayload(editData)),
                },
            );
            if (res.success) {
                setIsEditing(false);
                mutateExam();
            } else {
                notifications.show({ title: "Error", message: "Error saving exam: " + res.error, color: "red" });
            }
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Error saving exam: " + err.message, color: "red" });
        }
    };

    const handlePublish = async () => {
        if (!(await confirm({ title: "Publish exam", message: "Are you sure you want to publish this exam? Once published, questions cannot be edited.", confirmLabel: "Publish", danger: false }))) return;
        try {
            const res = await apiFetch(
                `/teacher/exams/${examId}`,
                session.access_token,
                {
                    method: "PUT",
                    body: JSON.stringify(
                        cleanPayload({ ...editData, status: "PUBLISHED" }),
                    ),
                },
            );
            if (res.success) mutateExam();
            else notifications.show({ title: "Error", message: "Error publishing exam: " + res.error, color: "red" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Error publishing exam: " + err.message, color: "red" });
        }
    };

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center py-20">
                <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
            </div>
        );
    }

    if (!exam) return <div>Exam not found.</div>;

    const accent = accentForSubject(exam.subject || exam.category || "");
    const gradedSubmissions = submissions.filter(
        (s: any) => s.status !== "IN_PROGRESS",
    );
    const avgScore = gradedSubmissions.length
        ? Math.round(
              gradedSubmissions.reduce((sum: number, s: any) => sum + (s.score || 0), 0) /
                  gradedSubmissions.length,
          )
        : 0;
    const completionRate = exam.enrolledCount
        ? Math.round((gradedSubmissions.length / exam.enrolledCount) * 100)
        : 0;

    return (
        <div className="w-full max-w-7xl mx-auto p-6 @container">
            <div className="mb-4 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <button onClick={onBack} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                    Exercises
                </button>
                {exam.subject && (
                    <>
                        <span>/</span>
                        <span>{exam.subject}</span>
                    </>
                )}
                {exam.batchName && (
                    <>
                        <span>/</span>
                        <span>{exam.batchName}</span>
                    </>
                )}
            </div>

            {/* @container/@2xl (not md:) - same reasoning as the @4xl grid split
                below: this row sits inside the sidebar's @container, so it needs
                to react to the ACTUAL available width after the sidebar's
                paddingLeft push, not the raw browser viewport. A viewport
                breakpoint stayed in flex-row (title+buttons side by side)
                regardless of how much the sidebar had eaten into this row's real
                width, so expanding the sidebar squished everything sideways
                instead of stacking the title above the buttons. min-w-0 on the
                flex-1 title block is still load-bearing on top of that - without
                it, the title's intrinsic width refuses to shrink even once the
                row is genuinely in row mode with real room to spare. */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 @2xl:p-8 mb-6 shadow-sm flex flex-col @2xl:flex-row items-start @2xl:items-center justify-between gap-6">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2 flex-wrap">
                        <button
                            onClick={onBack}
                            className="p-1.5 -ml-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <h1 className="text-2xl @2xl:text-3xl font-extrabold text-slate-900 dark:text-white break-words">
                            {exam.title}
                        </h1>
                        <span
                            className={`px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded-md ${exam.status === "PUBLISHED" ? "bg-emerald-600 text-white" : "bg-amber-500 text-white"}`}
                        >
                            {exam.status}
                        </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        {exam.subject && (
                            <Badge color={accent}>
                                {exam.subject}
                            </Badge>
                        )}
                        {exam.batchName && (
                            <Badge color="gray">
                                {exam.batchName}
                            </Badge>
                        )}
                        {exam.createdAt && (
                            <span className="text-xs text-slate-400">
                                Live since {new Date(exam.createdAt).toLocaleDateString("en-IN", { month: "long", day: "numeric", year: "numeric" })}
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-slate-400" style={{ whiteSpace: "pre-wrap" }}>
                        {exam.description || "No description provided."}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {!isEditing && (
                        <Button
                            variant="outline"
                            className="h-11 px-5 rounded-xl font-bold shadow-sm bg-white dark:bg-[#0B1121] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                            leftSection={<IconDownload size={16} />}
                            disabled={submissions.length === 0}
                            onClick={() => downloadResultsCsv(exam, submissions)}
                        >
                            Export Results
                        </Button>
                    )}
                    {exam.status === "DRAFT" && !isEditing && (
                        <>
                            <Button
                                variant="outline"
                                className="h-11 px-5 rounded-xl font-bold shadow-sm bg-white dark:bg-[#0B1121] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                                onClick={() => setIsEditing(true)}
                            >
                                <Edit2
                                    size={18}
                                    className="mr-2 text-slate-400"
                                />{" "}
                                Edit Exercise
                            </Button>
                            <Button
                                className="h-11 px-6 rounded-xl font-bold shadow-md shadow-emerald-600/20 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white transition-all flex items-center"
                                onClick={handlePublish}
                            >
                                <PlayCircle size={18} className="mr-2" />{" "}
                                Publish Exercise
                            </Button>
                        </>
                    )}
                    {isEditing && (
                        <>
                            <Button
                                variant="outline"
                                className="h-11 px-5 rounded-xl font-bold shadow-sm bg-white dark:bg-[#0B1121] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                                onClick={() => {
                                    setIsEditing(false);
                                    setEditData(exam);
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                className="h-11 px-6 rounded-xl font-bold shadow-md shadow-slate-900/20 bg-[#F87B1B] hover:bg-[#E06A0F] active:bg-[#E06A0F] text-white transition-all flex items-center"
                                onClick={handleSave}
                            >
                                <Save size={18} className="mr-2" /> Save Changes
                            </Button>
                        </>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                <StatCard label="Total Questions" value={exam.questions?.length || 0} icon={<FileText size={20} />} />
                <StatCard
                    label="Submissions"
                    value={`${gradedSubmissions.length}/${exam.enrolledCount || 0}`}
                    icon={<CheckCircle2 size={20} />}
                />
                <StatCard label="Average Score" value={`${avgScore}%`} icon={<TrendingUp size={20} />} />
                <StatCard label="Completion Rate" value={`${completionRate}%`} icon={<Eye size={20} />} />
            </div>

            {/* @container/@4xl (not lg:) - this 2/3+1/3 split needs to react to
                the ACTUAL space left after the sidebar's paddingLeft push, not
                raw viewport width. With a viewport breakpoint, an expanded
                (260px) sidebar left the same amount of "room" on paper as a
                collapsed (72px) one as far as `lg:` was concerned, so the
                columns stayed cramped-then-fine as you toggled the sidebar -
                container queries make it size off the real available width. */}
            <div className="grid grid-cols-1 @4xl:grid-cols-3 gap-6">
                <div className="@4xl:col-span-2 space-y-6">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Question Repository
                        </h2>
                        <span className="text-xs text-slate-400">
                            {exam.questions?.length || 0} question{(exam.questions?.length || 0) === 1 ? "" : "s"}
                        </span>
                    </div>
                    {isEditing ? (
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
                            <div className="grid grid-cols-1 @xl:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                        Exercise Title
                                    </label>
                                    <input
                                        value={editData.title}
                                        onChange={(e) =>
                                            setEditData({
                                                ...editData,
                                                title: e.target.value,
                                            })
                                        }
                                        className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1121] text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-[15px] font-medium"
                                        placeholder="Enter an engaging title..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                        Category
                                    </label>
                                    <input
                                        value={editData.category || ""}
                                        onChange={(e) =>
                                            setEditData({
                                                ...editData,
                                                category: e.target.value,
                                            })
                                        }
                                        className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1121] text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-[15px] font-medium"
                                        placeholder="e.g. Weekly Quiz, Midterm..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                        Opens At
                                    </label>
                                    <input
                                        type="datetime-local"
                                        value={toDatetimeLocal(editData.startTime)}
                                        onChange={(e) =>
                                            setEditData({
                                                ...editData,
                                                startTime: e.target.value || null,
                                            })
                                        }
                                        className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1121] text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-[15px] font-medium"
                                    />
                                    <p className="text-xs text-slate-400 mt-1">Students can&apos;t view or start the test before this time.</p>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                        Closes At
                                    </label>
                                    <input
                                        type="datetime-local"
                                        value={toDatetimeLocal(editData.endTime)}
                                        onChange={(e) =>
                                            setEditData({
                                                ...editData,
                                                endTime: e.target.value || null,
                                            })
                                        }
                                        className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1121] text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-[15px] font-medium"
                                    />
                                </div>
                                <div className="@xl:col-span-2">
                                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                        Description & Instructions
                                    </label>
                                    <textarea
                                        value={editData.description || ""}
                                        onChange={(e) =>
                                            setEditData({
                                                ...editData,
                                                description: e.target.value,
                                            })
                                        }
                                        onPaste={handleCleanPaste}
                                        rows={3}
                                        className="w-full p-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1121] text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-[15px] resize-none"
                                        placeholder="Add detailed instructions for your students..."
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                        Question Builder
                                    </h3>
                                    <span className="text-xs font-semibold text-slate-400">
                                        Total Points:{" "}
                                        {(editData.questions || []).reduce(
                                            (sum: number, q: any) =>
                                                sum + (q.points || 1),
                                            0,
                                        )}
                                    </span>
                                </div>

                                <div className="space-y-4">
                                    {(editData.questions || []).map(
                                        (q: any, idx: number) => (
                                            <div
                                                key={idx}
                                                className="bg-slate-50 dark:bg-[#0B1121] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                                            >
                                                <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-7 h-7 rounded-full bg-[#F87B1B] text-white flex items-center justify-center text-xs font-bold shrink-0">
                                                            {idx + 1}
                                                        </div>
                                                        <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                                                            {QUESTION_TYPES.map(
                                                                (t) => (
                                                                    <button
                                                                        key={
                                                                            t.value
                                                                        }
                                                                        type="button"
                                                                        onClick={() =>
                                                                            setQuestionType(
                                                                                idx,
                                                                                t.value,
                                                                            )
                                                                        }
                                                                        className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                                                                            (q.type ||
                                                                                "mcq") ===
                                                                            t.value
                                                                                ? "bg-[#F87B1B] text-white"
                                                                                : "bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                                                        }`}
                                                                    >
                                                                        {
                                                                            t.label
                                                                        }
                                                                    </button>
                                                                ),
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex items-center gap-1">
                                                            <input
                                                                type="number"
                                                                value={q.points ?? 5}
                                                                onChange={(e) =>
                                                                    updateQuestion(idx, {
                                                                        points: Number(e.target.value) || 0,
                                                                    })
                                                                }
                                                                min={1}
                                                                max={100}
                                                                className="w-14 h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium outline-none focus:border-[#F87B1B]"
                                                            />
                                                            <span className="text-xs text-slate-400">pts</span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                removeQuestion(
                                                                    idx,
                                                                )
                                                            }
                                                            className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                                        >
                                                            <IconTrash
                                                                size={16}
                                                            />
                                                        </button>
                                                    </div>
                                                </div>

                                                <textarea
                                                    value={q.text}
                                                    onChange={(e) =>
                                                        updateQuestion(idx, {
                                                            text: e.target
                                                                .value,
                                                        })
                                                    }
                                                    onPaste={handleCleanPaste}
                                                    rows={2}
                                                    placeholder="Enter the question text... (optional if an image is attached)"
                                                    className="w-full px-4 py-2.5 mb-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-sm font-medium resize-y"
                                                />

                                                <input
                                                    ref={(el) => {
                                                        fileInputRefs.current[idx] = el;
                                                    }}
                                                    type="file"
                                                    accept="image/*"
                                                    style={{ display: "none" }}
                                                    onChange={(e) => handleImageSelect(idx, e.target.files?.[0])}
                                                />
                                                {q.imageUrl ? (
                                                    <div className="relative w-fit mb-4">
                                                        <img
                                                            src={q.imageUrl}
                                                            alt={`Question ${idx + 1} image`}
                                                            className="h-[120px] w-auto object-contain rounded-md"
                                                            style={{ border: "1px solid rgba(148, 163, 184, 0.3)" }}
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => updateQuestion(idx, { imageUrl: undefined })}
                                                            className="absolute -top-2 -right-2 w-[22px] h-[22px] rounded-full bg-red-600 text-white flex items-center justify-center"
                                                        >
                                                            <IconX size={13} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <Button
                                                        type="button"
                                                        className="mb-4"
                                                        size="xs"
                                                        variant="light"
                                                        leftSection={uploadingIdx === idx ? <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" /> : <IconPhotoPlus size={14} />}
                                                        disabled={uploadingIdx === idx}
                                                        onClick={() => fileInputRefs.current[idx]?.click()}
                                                    >
                                                        {uploadingIdx === idx ? "Uploading…" : "Add image"}
                                                    </Button>
                                                )}

                                                {q.type ===
                                                "short_answer" ? (
                                                    <p className="text-sm italic text-slate-400 bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
                                                        Students will provide
                                                        a free-text response -
                                                        graded manually.
                                                    </p>
                                                ) : q.type === "fill_blank" ? (
                                                    <input
                                                        value={q.correctAnswer || ""}
                                                        onChange={(e) => updateQuestion(idx, { correctAnswer: e.target.value })}
                                                        onPaste={handleCleanPaste}
                                                        placeholder="Accepted answer (graded as an exact match, case-insensitive)"
                                                        className="w-full h-11 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-[#F87B1B]/10 focus:border-[#F87B1B] transition-all text-sm font-medium"
                                                    />
                                                ) : (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {(q.options || []).map(
                                                            (
                                                                opt: string,
                                                                oIdx: number,
                                                            ) => {
                                                                const isTrueFalse =
                                                                    q.type ===
                                                                    "true_false";
                                                                const isCorrect =
                                                                    q.correctAnswer ===
                                                                        opt &&
                                                                    opt !== "";
                                                                return (
                                                                    <button
                                                                        key={
                                                                            oIdx
                                                                        }
                                                                        type="button"
                                                                        onClick={() =>
                                                                            opt &&
                                                                            updateQuestion(
                                                                                idx,
                                                                                {
                                                                                    correctAnswer:
                                                                                        opt,
                                                                                },
                                                                            )
                                                                        }
                                                                        className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all ${
                                                                            isCorrect
                                                                                ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/10"
                                                                                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                                                                        }`}
                                                                    >
                                                                        <div
                                                                            className={`w-4 h-4 rounded-full border-2 shrink-0 ${isCorrect ? "border-emerald-600 bg-emerald-600" : "border-slate-300 dark:border-slate-600"}`}
                                                                        />
                                                                        {isTrueFalse ? (
                                                                            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                                                                {
                                                                                    opt
                                                                                }
                                                                            </span>
                                                                        ) : (
                                                                            <input
                                                                                value={
                                                                                    opt
                                                                                }
                                                                                onChange={(
                                                                                    e,
                                                                                ) => {
                                                                                    const nOpts =
                                                                                        [
                                                                                            ...q.options,
                                                                                        ];
                                                                                    nOpts[
                                                                                        oIdx
                                                                                    ] =
                                                                                        e.target.value;
                                                                                    const patch: any =
                                                                                        {
                                                                                            options:
                                                                                                nOpts,
                                                                                        };
                                                                                    if (
                                                                                        q.correctAnswer ===
                                                                                        opt
                                                                                    )
                                                                                        patch.correctAnswer =
                                                                                            e.target.value;
                                                                                    updateQuestion(
                                                                                        idx,
                                                                                        patch,
                                                                                    );
                                                                                }}
                                                                                onPaste={handleCleanPaste}
                                                                                onClick={(
                                                                                    e,
                                                                                ) =>
                                                                                    e.stopPropagation()
                                                                                }
                                                                                placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                                                                className="flex-1 bg-transparent outline-none text-sm font-medium text-slate-700 dark:text-slate-300"
                                                                            />
                                                                        )}
                                                                    </button>
                                                                );
                                                            },
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ),
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={addQuestion}
                                    className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-[#F87B1B] hover:text-[#F87B1B] dark:hover:text-[#F87B1B] transition-colors text-sm font-semibold"
                                >
                                    <IconPlus size={16} /> Add Question
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {exam.questions.map((q: any, idx: number) => {
                                const typeMeta = TYPE_META[q.type] || TYPE_META.mcq;
                                const borderColor =
                                    q.type === "short_answer"
                                        ? "#F59E0B"
                                        : q.type === "true_false"
                                          ? "#F87B1B"
                                          : q.type === "fill_blank"
                                            ? "#11224E"
                                            : "#F87B1B";
                                return (
                                <div
                                    key={idx}
                                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow overflow-hidden relative"
                                    style={{ borderLeft: `4px solid ${borderColor}` }}
                                >
                                    <div className="flex items-start gap-5">
                                        <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-800/20 border border-slate-200 dark:border-slate-700/50 flex items-center justify-center font-black text-[#F87B1B] dark:text-[#F87B1B] shrink-0 shadow-inner text-lg">
                                            {idx + 1}
                                        </div>
                                        <div className="flex-1 mt-1">
                                            <div className="flex items-center justify-between gap-3 mb-3">
                                                <Badge size="sm" color={typeMeta.color}>
                                                    {typeMeta.label}
                                                </Badge>
                                                <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">
                                                    {q.points || 1} pts
                                                </span>
                                            </div>
                                            <p className="font-bold text-slate-900 dark:text-white text-[17px] mb-5 leading-relaxed">
                                                {q.text}
                                            </p>
                                            {q.imageUrl && (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={q.imageUrl}
                                                    alt={`Question ${idx + 1} illustration`}
                                                    className="max-h-56 w-auto max-w-full rounded-xl border border-slate-200 dark:border-slate-700 mb-5 object-contain"
                                                />
                                            )}
                                            {q.type === "short_answer" ? (
                                                <p className="text-sm italic text-slate-400 bg-slate-50 dark:bg-slate-800/30 rounded-xl p-4 border border-slate-100 dark:border-slate-800/60">
                                                    Students provide a free-text response - graded manually.
                                                </p>
                                            ) : q.type === "fill_blank" ? (
                                                <div className="p-4 rounded-xl border-2 border-emerald-600/30 bg-emerald-50/50 dark:bg-emerald-900/10 flex items-center gap-3">
                                                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                                                    <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                                                        Accepted answer: {q.correctAnswer}
                                                    </span>
                                                </div>
                                            ) : (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                {(q.options || []).map(
                                                    (
                                                        opt: string,
                                                        oIdx: number,
                                                    ) => {
                                                        const isCorrect =
                                                            opt ===
                                                            q.correctAnswer;
                                                        const letter =
                                                            String.fromCharCode(
                                                                65 + oIdx,
                                                            );
                                                        return (
                                                            <div
                                                                key={oIdx}
                                                                className={`p-4 rounded-xl border-2 flex items-center gap-4 transition-all ${isCorrect ? "bg-emerald-50/50 dark:bg-emerald-900/10 border-emerald-600/30 dark:border-emerald-500/20 shadow-sm" : "bg-slate-50/50 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800/60"}`}
                                                            >
                                                                <div
                                                                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black transition-colors ${isCorrect ? "bg-emerald-600 text-white shadow-sm shadow-emerald-200 dark:shadow-none" : "bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"}`}
                                                                >
                                                                    {letter}
                                                                </div>
                                                                <span
                                                                    className={`text-sm font-semibold flex-1 break-words ${isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-slate-700 dark:text-slate-300"}`}
                                                                >
                                                                    {opt}
                                                                </span>
                                                                {isCorrect && (
                                                                    <CheckCircle2
                                                                        size={
                                                                            18
                                                                        }
                                                                        className="text-emerald-600 drop-shadow-sm"
                                                                    />
                                                                )}
                                                            </div>
                                                        );
                                                    },
                                                )}
                                            </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="space-y-6">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
                            Score Distribution
                        </h3>
                        {gradedSubmissions.length === 0 ? (
                            <p className="text-sm text-slate-400">No graded submissions yet.</p>
                        ) : (
                            <div className="space-y-3">
                                {gradedSubmissions.map((s: any) => {
                                    const pct = s.maxScore ? Math.round(((s.score || 0) / s.maxScore) * 100) : 0;
                                    return (
                                        <div key={s.id}>
                                            <div className="flex justify-between text-xs mb-1">
                                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                                    {s.studentName}
                                                </span>
                                                <span className="font-bold text-slate-500">{pct}%</span>
                                            </div>
                                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                                <div
                                                    className="h-full rounded-full transition-all"
                                                    style={{
                                                        width: `${pct}%`,
                                                        backgroundColor: pct >= 70 ? "#059669" : pct >= 40 ? "#F59E0B" : "#dc2626",
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 p-5 pb-3">
                            Recent Submissions
                        </h3>
                        {submissions.length === 0 ? (
                            <div className="p-8 flex flex-col items-center justify-center text-center">
                                <FileText className="w-10 h-10 text-slate-300 dark:text-slate-700 mb-3" />
                                <p className="text-slate-500 text-sm">No submissions yet.</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                {submissions.slice(0, 6).map((sub: any) => (
                                    <button
                                        key={sub.id}
                                        onClick={() => handleViewSubmission(sub)}
                                        disabled={loadingSubmissionId === sub.id}
                                        className="w-full p-4 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left disabled:opacity-50"
                                    >
                                        <div className="w-9 h-9 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800/30 text-[#11224E] dark:text-[#F87B1B] flex items-center justify-center font-bold text-sm">
                                            {sub.studentName[0]}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                                {sub.studentName}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {sub.status === "IN_PROGRESS"
                                                    ? "In progress"
                                                    : sub.status === "TERMINATED"
                                                      ? "Terminated"
                                                      : `${sub.score}/${sub.maxScore}`}
                                                {sub.strikes > 0 && (
                                                    <span className="ml-1.5 text-red-600 font-semibold">
                                                        · {sub.strikes} flag{sub.strikes === 1 ? "" : "s"}
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                        {loadingSubmissionId === sub.id ? (
                                            <Spinner size={16} className="text-slate-400" />
                                        ) : (
                                            <Eye size={16} className="text-slate-400" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Review Modal */}
            <AnimatePresence>
                {selectedSubmission && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setSelectedSubmission(null)}
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="relative bg-white dark:bg-[#0B1121] rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden"
                        >
                            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                                        {selectedSubmission.studentName}'s
                                        Submission
                                    </h2>
                                    <p className="text-sm text-slate-500 font-medium">
                                        Score: {selectedSubmission.score} /{" "}
                                        {selectedSubmission.maxScore} • Status:{" "}
                                        {selectedSubmission.status}
                                    </p>
                                </div>
                                <button
                                    onClick={() => setSelectedSubmission(null)}
                                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors font-medium text-sm"
                                >
                                    Close
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                                {selectedSubmission.strikes > 0 && (
                                    <div className="p-4 bg-red-50 border border-red-200 dark:bg-red-900/20 dark:border-red-800 rounded-xl flex gap-3 text-slate-800 dark:text-slate-100">
                                        <AlertTriangle
                                            size={20}
                                            className="shrink-0"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-bold mb-1">
                                                {selectedSubmission.status === "TERMINATED"
                                                    ? "Attempt Auto-Terminated"
                                                    : "Integrity Flags Detected"}
                                            </h4>
                                            <p className="text-sm mb-3">
                                                The anti-cheat system recorded{" "}
                                                {selectedSubmission.strikes}{" "}
                                                behavioral violation(s) during
                                                this attempt
                                                {selectedSubmission.status === "TERMINATED"
                                                    ? " - the exam was ended automatically once the strike limit was reached."
                                                    : "."}
                                            </p>
                                            {(selectedSubmission.cheatLogs || []).length > 0 && (
                                                <div className="space-y-1.5 bg-white/60 dark:bg-black/20 rounded-lg p-3">
                                                    {selectedSubmission.cheatLogs.map((log: any, idx: number) => (
                                                        <div key={idx} className="flex items-center justify-between gap-3 text-xs">
                                                            <span className="font-semibold">
                                                                {EVENT_TYPE_LABELS[log.eventType] || log.eventType}
                                                            </span>
                                                            <span className="text-red-600/70 dark:text-red-400/70 shrink-0">
                                                                {new Date(log.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div>
                                    <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-4">
                                        Answers Overview
                                    </h3>
                                    <div className="space-y-4">
                                        {selectedSubmission.questions.map(
                                            (q: any, idx: number) => {
                                                const studentAnswer =
                                                    selectedSubmission.answers.find(
                                                        (a: any) =>
                                                            a.qId === q.qId,
                                                    )?.answer;
                                                const isCorrect =
                                                    String(studentAnswer)
                                                        .trim()
                                                        .toLowerCase() ===
                                                    String(q.correctAnswer)
                                                        .trim()
                                                        .toLowerCase();

                                                return (
                                                    <div
                                                        key={idx}
                                                        className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-5 border border-slate-200 dark:border-slate-700"
                                                    >
                                                        <p className="font-semibold text-slate-900 dark:text-white mb-3">
                                                            {idx + 1}. {q.text}
                                                        </p>
                                                        {q.imageUrl && (
                                                            // eslint-disable-next-line @next/next/no-img-element
                                                            <img
                                                                src={q.imageUrl}
                                                                alt={`Question ${idx + 1} illustration`}
                                                                className="max-h-48 w-auto max-w-full rounded-lg border border-slate-200 dark:border-slate-700 mb-3 object-contain"
                                                            />
                                                        )}
                                                        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-4 text-sm">
                                                            <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                                                                <p className="text-slate-500 font-medium mb-1 text-xs uppercase tracking-wider">
                                                                    Student's
                                                                    Answer
                                                                </p>
                                                                <p
                                                                    className={`font-semibold ${!studentAnswer ? "text-slate-400 italic" : isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
                                                                >
                                                                    {studentAnswer ||
                                                                        "No Answer Submitted"}
                                                                </p>
                                                            </div>
                                                            <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                                                                <p className="text-slate-500 font-medium mb-1 text-xs uppercase tracking-wider">
                                                                    Correct
                                                                    Answer
                                                                </p>
                                                                <p className="font-semibold text-slate-900 dark:text-white">
                                                                    {
                                                                        q.correctAnswer
                                                                    }
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            },
                                        )}
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
