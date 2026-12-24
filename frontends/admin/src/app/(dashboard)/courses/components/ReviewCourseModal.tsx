"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/FormFields";
import { Chip, COURSE_STATUS_TONE } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import type { AdminCourse } from "./CourseRow";

export function ReviewCourseModal({
    course,
    token,
    onClose,
    onUpdated,
}: {
    course: AdminCourse | null;
    token: string;
    onClose: () => void;
    onUpdated: () => void;
}) {
    const notifications = useNotifications();
    const [reviewNote, setReviewNote] = useState("");
    const [busy, setBusy] = useState<string | null>(null);

    if (!course) return null;

    const decide = async (decision: "PUBLISHED" | "REJECTED") => {
        setBusy(decision);
        try {
            const res = await apiFetch(`/admin/courses/${course.id}/review`, token, {
                method: "PATCH",
                body: JSON.stringify({ decision, reviewNote: reviewNote.trim() || undefined }),
            });
            if (!res.success) throw new Error(res.error || "Failed to update subject");
            notifications.show({
                title: decision === "PUBLISHED" ? "Subject published" : "Subject rejected",
                message: `"${course.title}" is now ${decision.toLowerCase()}.`,
                color: decision === "PUBLISHED" ? "teal" : "red",
            });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setBusy(null);
        }
    };

    return (
        <Modal opened={!!course} onClose={onClose} title={course.title} size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={COURSE_STATUS_TONE[course.status] ?? "neutral"}>{course.status.replace("_", " ")}</Chip>
                    <span className="text-xs text-slate-500">
                        {course.batchName} · {course.ownerName || "Unknown owner"} · {course.ownerType === "ADMIN" ? "Admin-authored" : "Teacher-authored"}
                    </span>
                </div>

                {course.description && <p className="text-sm text-slate-600 dark:text-slate-300">{course.description}</p>}

                <Textarea
                    label="Review note (optional)"
                    placeholder="Internal note about this decision..."
                    minRows={3}
                    value={reviewNote}
                    onChange={setReviewNote}
                />

                <div className="flex items-center justify-end gap-2 flex-wrap">
                    <Button variant="outline" color="red" loading={busy === "REJECTED"} onClick={() => decide("REJECTED")}>
                        Reject
                    </Button>
                    <Button color="primary" loading={busy === "PUBLISHED"} onClick={() => decide("PUBLISHED")}>
                        Approve &amp; Publish
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
