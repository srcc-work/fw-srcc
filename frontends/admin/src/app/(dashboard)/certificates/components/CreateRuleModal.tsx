"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select, TextInput, NumberInput } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

interface Option {
    value: string;
    label: string;
}

const TRIGGER_OPTIONS = [
    { value: "BATCH_COMPLETION", label: "Batch completion" },
    { value: "ATTENDANCE_THRESHOLD", label: "Attendance % threshold" },
    { value: "SCORE_THRESHOLD", label: "Exam score % threshold" },
];

export function CreateRuleModal({
    token,
    batches,
    rule,
    onClose,
    onCreated,
}: {
    token: string;
    batches: Option[];
    /** Given when editing: the batch and trigger of a rule stay as they were. */
    rule?: { id: string; batchId: string; trigger: string; thresholdPercent: number | null; title: string } | null;
    onClose: () => void;
    onCreated: () => void;
}) {
    const notifications = useNotifications();
    const [batchId, setBatchId] = useState<string | null>(rule?.batchId ?? null);
    const [trigger, setTrigger] = useState<string | null>(rule?.trigger ?? "BATCH_COMPLETION");
    const [thresholdPercent, setThresholdPercent] = useState<number | "">(rule?.thresholdPercent ?? "");
    const [title, setTitle] = useState(rule?.title ?? "");
    const [saving, setSaving] = useState(false);

    const needsThreshold = trigger !== "BATCH_COMPLETION";
    const canSubmit = !!batchId && !!trigger && title.trim().length > 0 && (!needsThreshold || thresholdPercent !== "");

    const submit = async () => {
        if (!canSubmit) return;
        setSaving(true);
        try {
            const res = await apiFetch(rule ? `/admin/certificate-rules/${rule.id}` : "/admin/certificate-rules", token, {
                method: rule ? "PATCH" : "POST",
                body: JSON.stringify({
                    batchId,
                    trigger,
                    thresholdPercent: needsThreshold ? Number(thresholdPercent) : undefined,
                    title: title.trim(),
                }),
            });
            if (!res.success) throw new Error(res.error || "Failed to save rule");
            notifications.show({ color: "teal", message: rule ? "Rule updated." : "Auto-issue rule created." });
            onCreated();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to save rule." });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened onClose={onClose} title={rule ? "Edit auto-issue rule" : "New auto-issue rule"} size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                <Select label="Batch" required placeholder="Select a batch" value={batchId} onChange={setBatchId} data={batches} disabled={!!rule} />
                <Select label="Trigger" required value={trigger} onChange={setTrigger} disabled={!!rule} data={TRIGGER_OPTIONS} />
                {needsThreshold && (
                    <NumberInput
                        label={trigger === "ATTENDANCE_THRESHOLD" ? "Attendance % required" : "Score % required"}
                        required
                        min={1}
                        max={100}
                        value={thresholdPercent}
                        onChange={setThresholdPercent}
                    />
                )}
                <TextInput
                    label="Certificate title"
                    required
                    placeholder="e.g. Certificate of Excellence"
                    value={title}
                    onChange={setTitle}
                />
                <div className="screen-actions">
                    <Button variant="outline" color="gray" onClick={onClose}>Cancel</Button>
                    <Button loading={saving} disabled={!canSubmit} onClick={submit}>{rule ? "Save changes" : "Create rule"}</Button>
                </div>
            </div>
        </Modal>
    );
}
