"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, Textarea, Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

interface BatchOption {
    id: string;
    name: string;
    subject: string;
}

export function CreateCourseModal({
    opened,
    onClose,
    token,
    onCreated,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    onCreated: (courseId: string) => void;
}) {
    const notifications = useNotifications();
    const [batches, setBatches] = useState<BatchOption[]>([]);
    const [loadingBatches, setLoadingBatches] = useState(false);
    const [batchId, setBatchId] = useState<string | null>(null);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!opened || !token) return;
        setBatchId(null);
        setTitle("");
        setDescription("");
        setLoadingBatches(true);
        apiFetch("/teacher/courses/batch-options", token)
            .then((data) => {
                if (data.success) setBatches(data.batches);
            })
            .catch((err) => console.error(err))
            .finally(() => setLoadingBatches(false));
    }, [opened, token]);

    const handleCreate = async () => {
        if (!batchId || !title.trim()) {
            notifications.show({ title: "Missing info", message: "Pick a batch and give the subject a title.", color: "gray" });
            return;
        }
        setSaving(true);
        try {
            const data = await apiFetch("/courses", token, {
                method: "POST",
                body: JSON.stringify({ batchId, title: title.trim(), description: description.trim() || undefined }),
            });
            if (!data.success) throw new Error(data.error || "Failed to create subject");
            notifications.show({ title: "Created", message: "Subject created. Add modules and episodes next.", color: "teal" });
            onCreated(data.course.id);
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Create a subject" size="md">
            <div className="flex flex-col gap-4">
                <Select
                    label="Batch"
                    required
                    placeholder={loadingBatches ? "Loading your batches..." : "Select a batch"}
                    value={batchId}
                    onChange={setBatchId}
                    data={batches.map((b) => ({ value: b.id, label: `${b.name} · ${b.subject}` }))}
                    disabled={loadingBatches}
                />
                {!loadingBatches && batches.length === 0 && (
                    <p className="text-xs text-slate-500 -mt-2">You have no batches assigned yet, so you can't create a subject.</p>
                )}
                <TextInput label="Title" required placeholder="e.g. Accounts Fundamentals" value={title} onChange={setTitle} />
                <Textarea label="Description (optional)" placeholder="What will students learn in this subject?" value={description} onChange={setDescription} minRows={3} />
                <div className="flex items-center justify-end gap-2 mt-1">
                    <Button variant="light" color="gray" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button loading={saving} onClick={handleCreate}>Create subject</Button>
                </div>
            </div>
        </Modal>
    );
}
