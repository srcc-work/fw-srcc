"use client";

import { Modal } from "@/components/ui/Modal";
import { TextInput, Textarea, DateTimeInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Trash1, Upload1, Check, ClockThree } from "@tailgrids/icons";
import { useState, useEffect, useRef } from "react";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

const ACCEPT = "application/pdf,.doc,.docx,.ppt,.pptx,image/*";

interface Homework {
    id: string;
    title: string;
    description: string | null;
    fileName: string | null;
    fileUrl: string | null;
    dueAt: string;
    isPastDue: boolean;
    submissionCount?: number;
}

export function HomeworkModal({
    opened,
    onClose,
    classId,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    classId?: string;
    token?: string;
}) {
    const notifications = useNotifications();
    const [homework, setHomework] = useState<Homework[]>([]);
    const [loading, setLoading] = useState(false);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [dueAt, setDueAt] = useState<Date | null>(null);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [creating, setCreating] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (opened && classId && token) {
            fetchHomework();
        } else {
            setHomework([]);
            setTitle("");
            setDescription("");
            setDueAt(null);
            setPendingFile(null);
        }
    }, [opened, classId, token]);

    const fetchHomework = async () => {
        setLoading(true);
        try {
            const data = await apiFetch(`/classes/${classId}/homework`, token!);
            if (data.success) setHomework(data.homework);
        } catch (err: any) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!title.trim() || !dueAt || !classId || !token) {
            notifications.show({ title: "Missing info", message: "Title and due date are required.", color: "gray" });
            return;
        }
        setCreating(true);
        try {
            let fileName: string | undefined;
            let filePath: string | undefined;
            let fileType: string | undefined;

            if (pendingFile) {
                const urlData = await apiFetch(`/teacher/classes/${classId}/homework/upload-url`, token, {
                    method: "POST",
                    body: JSON.stringify({ fileName: pendingFile.name }),
                });
                if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
                const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: pendingFile });
                if (!uploadRes.ok) throw new Error("Failed to upload file");
                fileName = pendingFile.name;
                filePath = urlData.path;
                fileType = pendingFile.type;
            }

            const data = await apiFetch(`/teacher/classes/${classId}/homework`, token, {
                method: "POST",
                body: JSON.stringify({
                    title: title.trim(),
                    description: description.trim() || undefined,
                    fileName,
                    filePath,
                    fileType,
                    dueAt: dueAt.toISOString(),
                }),
            });
            if (!data.success) throw new Error(data.error || "Failed to assign homework");

            notifications.show({ title: "Assigned", message: "Homework assigned and students notified.", color: "teal" });
            setTitle("");
            setDescription("");
            setDueAt(null);
            setPendingFile(null);
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (homeworkId: string) => {
        if (!confirm("Delete this homework assignment? Student submissions will be removed too.")) return;
        try {
            await apiFetch(`/teacher/homework/${homeworkId}`, token!, { method: "DELETE" });
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Failed to delete homework", color: "red" });
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<span className="font-bold">Homework</span>}
            size="lg"
        >
            <div className="flex flex-col gap-4">
                {loading ? (
                    <div className="flex justify-center py-4">
                        <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                    </div>
                ) : homework.length > 0 ? (
                    <div className="flex flex-col gap-2">
                        {homework.map((hw) => (
                            <div key={hw.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                <div className="flex items-start justify-between gap-2 flex-nowrap">
                                    <div style={{ minWidth: 0 }}>
                                        <p className="text-sm font-bold truncate">{hw.title}</p>
                                        <p className="text-xs text-slate-500">
                                            Due {new Date(hw.dueAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                        </p>
                                        <div className="flex items-center gap-1.5 mt-1">
                                            <span className="inline-flex items-center gap-1 text-[10px] font-medium rounded-full px-1.5 py-0.5" style={{ backgroundColor: "#11224E", color: "#fff" }}>
                                                <Check size={10} /> {hw.submissionCount ?? 0} submitted
                                            </span>
                                            {hw.isPastDue && (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-medium rounded-full px-1.5 py-0.5 text-white" style={{ backgroundColor: "#e03131" }}>
                                                    <ClockThree size={10} /> Deadline passed
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(hw.id)}
                                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 shrink-0"
                                    >
                                        <Trash1 size={16} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm italic text-slate-500">No homework assigned for this class yet.</p>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold mb-2">Assign new homework</p>
                    <div className="flex flex-col gap-3">
                        <TextInput
                            label="Title"
                            placeholder="e.g. Chapter 4 practice problems"
                            value={title}
                            onChange={setTitle}
                        />
                        <Textarea
                            label="Instructions (optional)"
                            placeholder="What should students do?"
                            value={description}
                            onChange={setDescription}
                            minRows={2}
                        />
                        <DateTimeInput
                            label="Due date & time"
                            placeholder="Pick due date and time"
                            value={dueAt}
                            onChange={setDueAt}
                            clearable
                        />
                        <div className="flex items-center justify-between">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={ACCEPT}
                                style={{ display: "none" }}
                                onChange={(e) => setPendingFile(e.target.files?.[0] || null)}
                            />
                            <Button
                                size="xs"
                                variant="light"
                                leftSection={<Upload1 size={14} />}
                                onClick={() => fileInputRef.current?.click()}
                            >
                                {pendingFile ? pendingFile.name : "Attach a file (optional)"}
                            </Button>
                            {pendingFile && (
                                <button
                                    type="button"
                                    onClick={() => setPendingFile(null)}
                                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                    <Trash1 size={14} />
                                </button>
                            )}
                        </div>
                        <Button fullWidth onClick={handleCreate} loading={creating}>
                            Assign Homework
                        </Button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
