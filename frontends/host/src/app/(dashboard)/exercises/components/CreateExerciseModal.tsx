import React, { useMemo, useRef, useState } from "react";
import {
    Modal,
    Grid,
    TextInput,
    Select,
    Textarea,
    Group,
    Button,
    Stack,
    Text,
    SegmentedControl,
    NumberInput,
    Accordion,
    Badge,
    UnstyledButton,
    Image,
    Loader,
} from "@mantine/core";
import { IconPlus, IconTrash, IconFileText, IconPhotoPlus, IconX } from "@tabler/icons-react";
import { colors, radii } from "@/theme/tokens";
import { useMantineColorScheme } from "@mantine/core";
import { notifications } from "@mantine/notifications";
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
    const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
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
    // slots — e.g. Maths Monday/Wednesday, Science Tuesday/Thursday). Older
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

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <Group gap="xs">
                    <IconFileText size={18} style={{ color: tColors.primary }} />
                    <Text fw={700} size="lg" style={{ color: tColors.textPrimary }}>
                        Create Exercise
                    </Text>
                </Group>
            }
            size="80%"
            radius={radii.lg}
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    maxHeight: "calc(100vh - 60px)",
                    backgroundColor: tColors.surfaceCard,
                },
                header: { backgroundColor: tColors.surfaceCard },
                title: { color: tColors.textPrimary },
                body: {
                    padding: 0,
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    backgroundColor: tColors.surfaceCard,
                },
            }}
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
                        onChange={(e) => setCreateData({ ...createData, title: e.target.value })}
                        placeholder="e.g. Optics Fundamentals Test"
                        size="md"
                        radius={radii.md}
                    />

                    <Grid>
                        <Grid.Col span={6}>
                            <Select
                                label="Batch"
                                value={createData.batchId}
                                onChange={handleBatchChange}
                                data={batchOptions}
                                placeholder="Select a batch"
                                size="md"
                                radius={radii.md}
                                searchable
                            />
                        </Grid.Col>
                        <Grid.Col span={6}>
                            <Select
                                label="Subject"
                                description={createData.batchId ? undefined : "Select a batch first"}
                                value={createData.category}
                                onChange={(v) => setCreateData({ ...createData, category: v || "General" })}
                                data={subjectOptions.length > 0 ? subjectOptions : ["General"]}
                                disabled={!createData.batchId}
                                size="md"
                                radius={radii.md}
                            />
                        </Grid.Col>
                    </Grid>

                    <Grid align="flex-end">
                        <Grid.Col span={4}>
                            <TextInput
                                label="Opens At"
                                description="Can't view/start before this"
                                type="datetime-local"
                                value={createData.startTime}
                                onChange={(e) => setCreateData({ ...createData, startTime: e.target.value })}
                                size="md"
                                radius={radii.md}
                                styles={{ description: { minHeight: 18 } }}
                            />
                        </Grid.Col>
                        <Grid.Col span={4}>
                            <TextInput
                                label="Closes At"
                                description="Can't start after this"
                                type="datetime-local"
                                value={createData.endTime}
                                onChange={(e) => setCreateData({ ...createData, endTime: e.target.value })}
                                size="md"
                                radius={radii.md}
                                styles={{ description: { minHeight: 18 } }}
                            />
                        </Grid.Col>
                        <Grid.Col span={4}>
                            <TextInput
                                label="Duration (mins)"
                                description=" "
                                type="number"
                                value={String(createData.durationMinutes)}
                                onChange={(e) => setCreateData({ ...createData, durationMinutes: Number(e.target.value) })}
                                size="md"
                                radius={radii.md}
                                styles={{ description: { minHeight: 18 } }}
                            />
                        </Grid.Col>
                    </Grid>

                    <Accordion variant="separated" radius={radii.md}>
                        <Accordion.Item value="advanced">
                            <Accordion.Control>
                                <Text size="sm" fw={600} c="dimmed">
                                    Advanced settings (description, max score)
                                </Text>
                            </Accordion.Control>
                            <Accordion.Panel>
                                <Grid>
                                    <Grid.Col span={12}>
                                        <Textarea
                                            label="Description"
                                            value={createData.description}
                                            onChange={(e) => setCreateData({ ...createData, description: e.target.value })}
                                            onPaste={handleCleanPaste}
                                            placeholder="Instructions for students..."
                                            minRows={2}
                                            autosize
                                            size="sm"
                                            radius={radii.md}
                                        />
                                    </Grid.Col>
                                    <Grid.Col span={4}>
                                        <TextInput
                                            label="Max Score"
                                            type="number"
                                            value={String(createData.maxScore)}
                                            onChange={(e) => setCreateData({ ...createData, maxScore: Number(e.target.value) })}
                                            size="sm"
                                            radius={radii.md}
                                        />
                                    </Grid.Col>
                                </Grid>
                            </Accordion.Panel>
                        </Accordion.Item>
                    </Accordion>

                    <div>
                        <Group justify="space-between" align="center" mb={16}>
                            <Group gap="sm">
                                <Text
                                    fw={700}
                                    size="md"
                                    style={{
                                        color: tColors.textPrimary,
                                        textTransform: "uppercase",
                                        letterSpacing: "0.05em",
                                    }}
                                >
                                    Question List
                                </Text>
                                <Badge variant="light" color="ocean">
                                    Total Points: {totalPoints}
                                </Badge>
                            </Group>
                            <Button
                                size="sm"
                                variant="light"
                                color="ocean"
                                radius={radii.md}
                                leftSection={<IconPlus size={16} />}
                                onClick={() =>
                                    setQuestions([
                                        ...questions,
                                        {
                                            qId: questions.length + 1,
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
                        </Group>

                        <Stack gap="lg">
                            {questions.map((q, idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        backgroundColor: tColors.surfaceCard,
                                        border: `1px solid ${tColors.border}`,
                                        padding: 20,
                                        borderRadius: 14,
                                        position: "relative",
                                    }}
                                >
                                    <Group justify="space-between" align="flex-start" mb={12}>
                                        <Group gap="sm">
                                            <div
                                                style={{
                                                    width: 24,
                                                    height: 24,
                                                    borderRadius: "50%",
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
                                                size="xs"
                                                value={q.type || "mcq"}
                                                onChange={(v) => setQuestionType(idx, v)}
                                                data={QUESTION_TYPES}
                                            />
                                        </Group>
                                        <Group gap="xs">
                                            <NumberInput
                                                value={q.points ?? 5}
                                                onChange={(v) => updateQuestion(idx, { points: Number(v) || 0 })}
                                                min={1}
                                                max={100}
                                                size="xs"
                                                w={80}
                                                leftSection={
                                                    <Text size="xs" c="dimmed" fw={700}>
                                                        PTS
                                                    </Text>
                                                }
                                                leftSectionWidth={32}
                                            />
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
                                                <IconTrash size={16} />
                                            </button>
                                        </Group>
                                    </Group>

                                    <Textarea
                                        mb={12}
                                        size="md"
                                        radius={radii.md}
                                        autosize
                                        minRows={2}
                                        value={q.text}
                                        onChange={(e) => updateQuestion(idx, { text: e.target.value })}
                                        onPaste={handleCleanPaste}
                                        placeholder="Enter the question text... (optional if an image is attached)"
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
                                            <Image
                                                src={q.imageUrl}
                                                alt={`Question ${idx + 1} image`}
                                                radius={radii.md}
                                                h={140}
                                                w="auto"
                                                fit="contain"
                                                style={{ border: `1px solid ${tColors.border}` }}
                                            />
                                            <UnstyledButton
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
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                }}
                                            >
                                                <IconX size={13} />
                                            </UnstyledButton>
                                        </div>
                                    ) : (
                                        <Button
                                            mb={16}
                                            size="xs"
                                            variant="light"
                                            color="ocean"
                                            radius={radii.md}
                                            leftSection={uploadingIdx === idx ? <Loader size={12} /> : <IconPhotoPlus size={14} />}
                                            disabled={uploadingIdx === idx}
                                            onClick={() => fileInputRefs.current[idx]?.click()}
                                        >
                                            {uploadingIdx === idx ? "Uploading…" : "Add image"}
                                        </Button>
                                    )}

                                    {q.type === "short_answer" ? (
                                        <Textarea
                                            disabled
                                            minRows={2}
                                            placeholder="Students will provide a text-based response to this question."
                                            styles={{ input: { fontStyle: "italic" } }}
                                        />
                                    ) : q.type === "fill_blank" ? (
                                        <TextInput
                                            size="md"
                                            radius={radii.md}
                                            value={q.correctAnswer}
                                            onChange={(e) => updateQuestion(idx, { correctAnswer: e.target.value })}
                                            onPaste={handleCleanPaste}
                                            placeholder="Accepted answer (graded as an exact match, case-insensitive)"
                                        />
                                    ) : (
                                        <Grid>
                                            {(q.options || []).map((opt: string, oIdx: number) => {
                                                const isTrueFalse = q.type === "true_false";
                                                const isCorrect = q.correctAnswer === opt && opt !== "";
                                                return (
                                                    <Grid.Col key={oIdx} span={6}>
                                                        <UnstyledButton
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
                                                                        ? "rgba(3,105,161,0.15)"
                                                                        : "#EFF8FF"
                                                                    : "transparent",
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
                                                                <Text size="sm">{opt}</Text>
                                                            ) : (
                                                                <TextInput
                                                                    variant="unstyled"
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
                                                                    size="sm"
                                                                    style={{ flex: 1 }}
                                                                    styles={{
                                                                        input: {
                                                                            border: "none",
                                                                            backgroundColor: "transparent",
                                                                            minHeight: "auto",
                                                                            height: "auto",
                                                                            padding: 0,
                                                                        },
                                                                    }}
                                                                />
                                                            )}
                                                        </UnstyledButton>
                                                    </Grid.Col>
                                                );
                                            })}
                                        </Grid>
                                    )}
                                </div>
                            ))}
                        </Stack>
                    </div>
                </div>
            </div>

            <Group
                justify="flex-end"
                p="md"
                style={{
                    borderTop: `1px solid ${tColors.border}`,
                    backgroundColor: tColors.surfaceCard,
                }}
            >
                <Button
                    variant="subtle"
                    color="gray"
                    radius={radii.md}
                    onClick={onClose}
                    disabled={saving}
                    size="lg"
                >
                    Cancel
                </Button>
                <Button
                    onClick={onSave}
                    loading={saving}
                    color="ocean"
                    radius={radii.md}
                    size="lg"
                >
                    Publish Exercise
                </Button>
            </Group>
        </Modal>
    );
}
