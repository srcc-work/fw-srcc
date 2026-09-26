"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

interface Option {
    value: string;
    label: string;
}

export function IssueBookModal({
    token,
    books,
    students,
    onClose,
    onIssued,
}: {
    token: string;
    books: Option[];
    students: Option[];
    onClose: () => void;
    onIssued: () => void;
}) {
    const notifications = useNotifications();
    const [bookId, setBookId] = useState<string | null>(null);
    const [studentId, setStudentId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const canSubmit = !!bookId && !!studentId;

    const submit = async () => {
        if (!canSubmit) return;
        setSaving(true);
        try {
            const res = await apiFetch("/admin/library/issue", token, {
                method: "POST",
                body: JSON.stringify({ bookId, studentId }),
            });
            if (!res.success) throw new Error(res.error || "Failed to issue book");
            notifications.show({ color: "teal", message: "Book issued." });
            onIssued();
            onClose();
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to issue book." });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened onClose={onClose} title="Issue a book" size="sm" placement="drawer">
            <div className="flex flex-col gap-4">
                <Select label="Book" required placeholder="Select a book" value={bookId} onChange={setBookId} data={books} />
                <Select label="Student" required placeholder="Select a student" value={studentId} onChange={setStudentId} data={students} />
                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" color="gray" onClick={onClose}>Cancel</Button>
                    <Button loading={saving} disabled={!canSubmit} onClick={submit}>Issue book</Button>
                </div>
            </div>
        </Modal>
    );
}
