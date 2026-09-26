"use client";
import { useState } from "react";
import useSWR from "swr";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select, TextInput, Textarea } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Option {
    value: string;
    label: string;
}

export function IssueCertificateModal({
    token,
    students,
    batches,
    onClose,
    onIssued,
}: {
    token: string;
    students: Option[];
    batches: Option[];
    onClose: () => void;
    onIssued: () => void;
}) {
    const notifications = useNotifications();
    const [studentId, setStudentId] = useState<string | null>(null);
    const [batchId, setBatchId] = useState<string | null>(null);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [templateId, setTemplateId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const { data: templatesData } = useSWR(["/admin/document-templates?type=CERTIFICATE", token], swrFetcher);
    const templateOptions = (templatesData?.templates || []).map((t: any) => ({ value: t.id, label: t.name }));

    const canSubmit = !!studentId && title.trim().length > 0;

    const submit = async () => {
        if (!canSubmit) return;
        setSaving(true);
        try {
            const res = await apiFetch("/admin/certificates", token, {
                method: "POST",
                body: JSON.stringify({
                    studentId,
                    batchId: batchId || undefined,
                    title: title.trim(),
                    description: description.trim() || undefined,
                    templateId: templateId || undefined,
                }),
            });
            if (!res.success) throw new Error(res.error || "Failed to issue certificate");
            notifications.show({ color: "teal", message: "Certificate issued." });
            onIssued();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to issue certificate." });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened onClose={onClose} title="Issue certificate manually" size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                <Select
                    label="Student"
                    required
                    placeholder="Select a student"
                    value={studentId}
                    onChange={setStudentId}
                    data={students}
                />
                <Select
                    label="Batch"
                    description="Optional - link this certificate to a specific batch"
                    placeholder="No batch"
                    value={batchId}
                    onChange={setBatchId}
                    data={batches}
                    clearable
                />
                <TextInput
                    label="Certificate title"
                    required
                    placeholder="e.g. Certificate of Completion - Achiever XI"
                    value={title}
                    onChange={setTitle}
                />
                <Select
                    label="Template"
                    description="Renders a real certificate image the student can download/share. Leave blank to issue a record with no rendered file."
                    placeholder={templateOptions.length ? "Select a template" : "No templates yet - create one first"}
                    value={templateId}
                    onChange={setTemplateId}
                    data={templateOptions}
                    clearable
                />
                <Textarea
                    label="Description"
                    placeholder="Optional note shown alongside the certificate"
                    value={description}
                    onChange={setDescription}
                    minRows={2}
                />
                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" color="gray" onClick={onClose}>Cancel</Button>
                    <Button loading={saving} disabled={!canSubmit} onClick={submit}>Issue certificate</Button>
                </div>
            </div>
        </Modal>
    );
}
