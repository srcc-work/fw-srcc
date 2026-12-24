import React, { useMemo, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { ImportQuestionsModal } from "./ImportQuestionsModal";
import { Button } from "@/components/ui/Button";
import { TextInput, Select, SegmentedControl } from "@/components/ui/FormFields";
import { Plus, Trash1, FileText, Gallery, Close, ChevronDown } from "@tailgrids/icons";
import { colors, radii } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useNotifications } from "@/lib/toast";
import { handleCleanPaste } from "@/lib/pasteClean";

interface CreateExerciseModalProps {
    opened: boolean;
    onClose: () => void;
    createData: any;
    setCreateData: (data: any) => void;
    questions: any[];
    setQuestions: (qs: any[]) => void;
    teacherBatches: any[];
    saving: boolean;
    onSave: () => void;
    onUploadQuestionImage: (file: File) => Promise<string>;
}

const QUESTION_TYPES = [
    { label: "MCQ", value: "mcq" },
    { label: "Short Answer", value: "short_answer" },
    { label: "True/False", value: "true_false" },
    { label: "Fill in the Blank", value: "fill_blank" },
];

const SPAN_CLASS: Record<number, string> = {
    4: "col-span-12 sm:col-span-4",
    6: "col-span-12 sm:col-span-6",
    12: "col-span-12",
};

function GridCol({ span, children }: { span: number; children: React.ReactNode }) {
    return <div className={SPAN_CLASS[span] ?? "col-span-12"}>{children}</div>;
}

export function CreateExerciseModal({
    opened,
    onClose,
    createData,
    setCreateData,
    questions,
    setQuestions,
    teacherBatches,
    saving,
    onSave,
    onUploadQuestionImage,
}: CreateExerciseModalProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;
    const notifications = useNotifications();
    const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
    const [advancedOpen, setAdvancedOpen] = useState(false);
    const [importing, setImporting] = useState(false);
    const fileInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

    const batchOptions = useMemo(
        () => teacherBatches.map((b: any) => ({ value: b.id, label: b.name })),
        [teacherBatches],
    );

    const selectedBatch = useMemo(
        () => teacherBatches.find((b: any) => b.id === createData.batchId),
        [teacherBatches, createData.batchId],
    );

    // A batch's real subjects live in its per-day availability slots (a batch
    // can legitimately teach more than one subject across different weekly
    // slots - e.g. Maths Monday/Wednesday, Science Tuesday/Thursday). Older
    // batches predating that per-slot data fall back to splitting the
    // denormalized batch.subject string ("Maths, Science").
    const subjectOptions = useMemo(() => {
        if (!selectedBatch) return [];
        const fromSlots = new Set<string>();
        const availability = selectedBatch.availability || {};
        Object.values(availability).forEach((day: any) => {
            if (!day?.enabled || !Array.isArray(day.slots)) return;
            day.slots.forEach((slot: any) => {
                if (slot?.subject) fromSlots.add(slot.subject);
            });
        });
        if (fromSlots.size > 0) return Array.from(fromSlots);
        return (selectedBatch.subject || "")
            .split(",")
            .map((s: string) => s.trim())
            .filter(Boolean);
    }, [selectedBatch]);

    // Selecting a new batch resets the subject to whatever that batch
    // actually offers instead of leaving a stale value from the old batch.
    function handleBatchChange(batchId: string | null) {
        const batch = teacherBatches.find((b: any) => b.id === batchId);
        const availability = batch?.availability || {};
        const fromSlots = new Set<string>();
        Object.values(availability).forEach((day: any) => {
            if (!day?.enabled || !Array.isArray(day.slots)) return;
            day.slots.forEach((slot: any) => {
                if (slot?.subject) fromSlots.add(slot.subject);
            });
        });
        const nextSubjects = fromSlots.size > 0
            ? Array.from(fromSlots)
            : (batch?.subject || "").split(",").map((s: string) => s.trim()).filter(Boolean);
        setCreateData({
            ...createData,
            batchId: batchId || "",
            category: nextSubjects[0] || "General",
        });
    }

    const totalPoints = questions.reduce((sum, q) => sum + (q.points || 1), 0);

    function updateQuestion(idx: number, patch: any) {
        const nq = [...questions];
        nq[idx] = { ...nq[idx], ...patch };
        setQuestions(nq);
    }

    async function handleImageSelect(idx: number, file: File | undefined) {
        if (!file) return;
        setUploadingIdx(idx);
        try {
            const imageUrl = await onUploadQuestionImage(file);
            updateQuestion(idx, { imageUrl });
        } catch (err: any) {
            notifications.show({
                title: "Upload failed",
                message: err?.message || "Couldn't upload the image. Try again.",
                color: "red",
            });
        } finally {
            setUploadingIdx(null);
        }
    }

    function setQuestionType(idx: number, type: string) {
        if (type === "true_false") {
            updateQuestion(idx, { type, options: ["True", "False"], correctAnswer: "" });
        } else if (type === "short_answer" || type === "fill_blank") {
            updateQuestion(idx, { type, options: [], correctAnswer: "" });
        } else {
            updateQuestion(idx, { type, options: ["", "", "", ""], correctAnswer: "" });
        }
    }

    const rawInputClass = "w-full rounded-lg px-3 py-2 text-sm outline-none transition-colors";
    const rawInputStyle = { backgroundColor: tColors.surface, border: `1px solid ${tColors.border}`, color: tColors.textPrimary };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <div className="flex items-center gap-2">
                    <FileText size={18} style={{ color: tColors.primary }} />
                    <span className="font-bold text-lg" style={{ color: tColors.textPrimary }}>
                        Create Exercise
                    </span>
                </div>
            }
            size="xl"
            noPadding
        >
            <div style={{ flex: 1, overflowY: "auto" }}>
                <div
                    style={{
                        padding: 24,
                        display: "flex",
                        flexDirection: "column",
                        gap: 20,
                        background: tColors.surface,
                    }}
                >
                    <TextInput
                        label="Exercise Title"
                        value={createData.title}
                        onChange={(v) => setCreateData({ ...createData, title: v })}
                        placeholder="e.g. Optics Fundamentals Test"
                    />

                    <div className="grid grid-cols-12 gap-4">
                        <GridCol span={6}>
                            <Select
                                label="Batch"
                                value={createData.batchId}
                                onChange={handleBatchChange}
                                data={batchOptions}
                                placeholder="Select a batch"
                            />
                        </GridCol>
                        <GridCol span={6}>
                            <Select
                                label="Subject"
                                description={createData.batchId ? undefined : "Select a batch first"}
                                value={createData.category}
                                onChange={(v) => setCreateData({ ...createData, category: v || "General" })}
                                data={subjectOptions.length > 0 ? subjectOptions : ["General"]}
                                disabled={!createData.batchId}
                            />
                        </GridCol>
                    </div>

                    <div className="grid grid-cols-12 gap-4 items-end">
                        <GridCol span={4}>
                            <TextInput
                                label="Opens At"
                                description="Can't view/start before this"
                                type="datetime-local"
                                value={createData.startTime}
                                onChange={(v) => setCreateData({ ...createData, startTime: v })}
                            />
                        </GridCol>
                        <GridCol span={4}>
                            <TextInput
                                label="Closes At"
                                description="Can't start after this"
                                type="datetime-local"
                                value={createData.endTime}
                                onChange={(v) => setCreateData({ ...createData, endTime: v })}
                            />
                        </GridCol>
                        <GridCol span={4}>
                            <TextInput
                                label="Duration (mins)"
                                description=" "
                                type="number"
                                value={String(createData.durationMinutes)}
                                onChange={(v) => setCreateData({ ...createData, durationMinutes: Number(v) })}
                            />
                        </GridCol>
                    </div>

                    <div className="rounded-lg" style={{ border: `1px solid ${tColors.border}` }}>
                        <button
                            type="button"
                            onClick={() => setAdvancedOpen((v) => !v)}
                            className="w-full flex items-center justify-between px-4 py-3"
                        >
                            <span className="text-sm font-semibold" style={{ color: tColors.textMuted }}>
                                Advanced settings (description, max score)
                            </span>
                            <ChevronDown
                                size={16}
                                style={{
                                    color: tColors.textMuted,
                                    transform: advancedOpen ? "rotate(180deg)" : "none",
                                    transition: "transform 0.15s",
                                }}
                            />
                        </button>
                        {advancedOpen && (
                            <div className="px-4 pb-4">
                                <div className="grid grid-cols-12 gap-4">
                                    <GridCol span={12}>
                                        <label className="block text-sm font-medium mb-1.5" style={{ color: tColors.textPrimary }}>
                                            Description
                                        </label>
                                        <textarea
                                            value={createData.description}
                                            onChange={(e) => setCreateData({ ...createData, description: e.target.value })}
                                            onPaste={handleCleanPaste}
                                            placeholder="Instructions for students..."
                                            rows={2}
                                            className={`${rawInputClass} resize-y`}
                                            style={rawInputStyle}
                                        />
                                    </GridCol>
                                    <GridCol span={4}>
                                        <TextInput
                                            label="Max Score"
                                            type="number"
                                            value={String(createData.maxScore)}
                                            onChange={(v) => setCreateData({ ...createData, maxScore: Number(v) })}
                                        />
                                    </GridCol>
                                </div>
                            </div>
                        )}
                    </div>

                    <div>
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2.5">
                                <span
                                    className="font-bold text-sm"
                                    style={{
                                        color: tColors.textPrimary,
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em",
                                    }}
                                >
                                    Question List
                                </span>
                                <span
                                    className="text-xs font-medium rounded-full px-2.5 py-0.5"
                                    style={{ backgroundColor: tColors.primary, color: "#FFFFFF" }}
                                >
                                    Total Points: {totalPoints}
                                </span>
                            </div>
                            <div className="flex gap-2">
                            <Button size="sm" variant="outline" leftSection={<FileText size={16} />} onClick={() => setImporting(true)}>From a PDF</Button>
                            <Button
                                size="sm"
                                variant="light"
                                leftSection={<Plus size={16} />}
                                onClick={() =>
                                    setQuestions([
                                        ...questions,
                                        {
                                            qId: Math.max(0, ...questions.map((x) => x.qId)) + 1,
                                            text: "",
                                            type: "mcq",
                                            points: 5,
                                            options: ["", "", "", ""],
                                            correctAnswer: "",
                                        },
                                    ])
                                }
                            >
                                Add Question
                            </Button>
                            </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column" }}>
                            {questions.map((q, idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        borderTop: `1px solid ${tColors.border}`,
                                        padding: "20px 0",
                                        position: "relative",
                                    }}
                                >
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="flex items-center gap-2.5">
                                            <div
                                                style={{
                                                    width: 26,
                                                    height: 26,
                                                    borderRadius: 6,
                                                    background: tColors.primary,
                                                    color: "white",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    flexShrink: 0,
                                                }}
                                            >
                                                {idx + 1}
                                            </div>
                                            <SegmentedControl
                                                value={q.type || "mcq"}
                                                onChange={(v) => setQuestionType(idx, v)}
                                                data={QUESTION_TYPES}
                                            />
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <select aria-label={`Level of question ${idx + 1}`} value={q.difficulty ?? ""} onChange={(e) => updateQuestion(idx, { difficulty: e.target.value || undefined })} className="rounded-lg px-2 py-1 text-xs outline-none" style={{ ...rawInputStyle, width: 90 }}>
                                                <option value="">Level</option><option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                                            </select>
                                            <div className="relative">
                                                <span
                                                    className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold pointer-events-none"
                                                    style={{ color: tColors.textMuted }}
                                                >
                                                    PTS
                                                </span>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={100}
                                                    value={q.points ?? 5}
                                                    onChange={(e) => updateQuestion(idx, { points: Number(e.target.value) || 0 })}
                                                    className="rounded-lg pl-9 pr-2 py-1 text-xs outline-none"
                                                    style={{ ...rawInputStyle, width: 80 }}
                                                />
                                            </div>
                                            <button
                                                onClick={() => setQuestions(questions.filter((_, i) => i !== idx))}
                                                style={{
                                                    padding: 6,
                                                    border: "none",
                                                    background: "transparent",
                                                    color: colors.danger,
                                                    cursor: "pointer",
                                                    borderRadius: radii.sm,
                                                }}
                                            >
                                                <Trash1 size={16} />
                                            </button>
                                        </div>
                                    </div>

                                    <textarea
                                        value={q.text}
                                        onChange={(e) => updateQuestion(idx, { text: e.target.value })}
                                        onPaste={handleCleanPaste}
                                        placeholder="Enter the question text... (optional if an image is attached)"
                                        rows={2}
                                        className={`${rawInputClass} resize-y`}
                                        style={{ ...rawInputStyle, marginBottom: 12 }}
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
                                        <div style={{ position: "relative", width: "fit-content", marginBottom: 16 }}>
                                            <img
                                                src={q.imageUrl}
                                                alt={`Question ${idx + 1} image`}
                                                style={{
                                                    height: 140,
                                                    width: "auto",
                                                    objectFit: "contain",
                                                    borderRadius: radii.md,
                                                    border: `1px solid ${tColors.border}`,
                                                }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => updateQuestion(idx, { imageUrl: undefined })}
                                                style={{
                                                    position: "absolute",
                                                    top: -8,
                                                    right: -8,
                                                    width: 22,
                                                    height: 22,
                                                    borderRadius: "50%",
                                                    background: colors.danger,
                                                    color: "white",
                                                    border: "none",
                                                    cursor: "pointer",
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                }}
                                            >
                                                <Close size={13} />
                                            </button>
                                        </div>
                                    ) : (
                                        <div style={{ marginBottom: 16 }}>
                                            <Button
                                                size="xs"
                                                variant="light"
                                                leftSection={
                                                    uploadingIdx === idx ? (
                                                        <span className="w-3 h-3 rounded-full border-2 border-slate-300 border-t-[#11224E] animate-spin inline-block" />
                                                    ) : (
                                                        <Gallery size={14} />
                                                    )
                                                }
                                                disabled={uploadingIdx === idx}
                                                onClick={() => fileInputRefs.current[idx]?.click()}
                                            >
                                                {uploadingIdx === idx ? "Uploading…" : "Add image"}
                                            </Button>
                                        </div>
                                    )}

                                    {q.type === "short_answer" ? (
                                        <textarea
                                            disabled
                                            rows={2}
                                            placeholder="Students will provide a text-based response to this question."
                                            className={`${rawInputClass} resize-y`}
                                            style={{ ...rawInputStyle, fontStyle: "italic", opacity: 0.7 }}
                                        />
                                    ) : q.type === "fill_blank" ? (
                                        <input
                                            value={q.correctAnswer}
                                            onChange={(e) => updateQuestion(idx, { correctAnswer: e.target.value })}
                                            onPaste={handleCleanPaste}
                                            placeholder="Accepted answer (graded as an exact match, case-insensitive)"
                                            className={rawInputClass}
                                            style={rawInputStyle}
                                        />
                                    ) : (
                                        <div className="grid grid-cols-2 gap-4">
                                            {(q.options || []).map((opt: string, oIdx: number) => {
                                                const isTrueFalse = q.type === "true_false";
                                                const isCorrect = q.correctAnswer === opt && opt !== "";
                                                return (
                                                    <button
                                                        type="button"
                                                        key={oIdx}
                                                        onClick={() => opt && updateQuestion(idx, { correctAnswer: opt })}
                                                        style={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            gap: 10,
                                                            width: "100%",
                                                            padding: "8px 12px",
                                                            borderRadius: radii.md,
                                                            border: `1.5px solid ${isCorrect ? tColors.primary : tColors.border}`,
                                                            backgroundColor: isCorrect
                                                                ? isDark
                                                                    ? "rgba(17,34,78,0.15)"
                                                                    : "rgba(17,34,78,0.04)"
                                                                : "transparent",
                                                            textAlign: "left",
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        <div
                                                            style={{
                                                                width: 16,
                                                                height: 16,
                                                                borderRadius: "50%",
                                                                border: `2px solid ${isCorrect ? tColors.primary : tColors.border}`,
                                                                backgroundColor: isCorrect ? tColors.primary : "transparent",
                                                                flexShrink: 0,
                                                            }}
                                                        />
                                                        {isTrueFalse ? (
                                                            <span className="text-sm" style={{ color: tColors.textPrimary }}>{opt}</span>
                                                        ) : (
                                                            <input
                                                                value={opt}
                                                                onChange={(e) => {
                                                                    const nOpts = [...q.options];
                                                                    nOpts[oIdx] = e.target.value;
                                                                    const patch: any = { options: nOpts };
                                                                    if (q.correctAnswer === opt) patch.correctAnswer = e.target.value;
                                                                    updateQuestion(idx, patch);
                                                                }}
                                                                onPaste={handleCleanPaste}
                                                                onClick={(e) => e.stopPropagation()}
                                                                placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                                                className="flex-1 text-sm outline-none bg-transparent"
                                                                style={{ color: tColors.textPrimary }}
                                                            />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <div
                className="flex items-center justify-end gap-3 p-4"
                style={{
                    borderTop: `1px solid ${tColors.border}`,
                    backgroundColor: tColors.surfaceCard,
                }}
            >
                <Button
                    variant="subtle"
                    color="gray"
                    onClick={onClose}
                    disabled={saving}
                    size="lg"
                >
                    Cancel
                </Button>
                <Button
                    onClick={onSave}
                    loading={saving}
                    size="lg"
                >
                    Save Draft
                </Button>
            </div>
            {importing && (
                <ImportQuestionsModal onClose={() => setImporting(false)} onAdd={(added) => {
                    const kept = questions.filter((q) => q.text?.trim() || q.imageUrl);
                    setQuestions([...kept, ...added].map((q, i) => ({ ...q, qId: i + 1 })));
                }} />
            )}
        </Modal>
    );
}
