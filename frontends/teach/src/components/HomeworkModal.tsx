"use client";

import { AlmiraPicker } from "@/components/almira/AlmiraPicker";
import { Modal } from "@/components/ui/Modal";
import { TextInput, Textarea, DateTimeInput } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Pencil1, Trash1, Upload1 } from "@tailgrids/icons";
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
    const confirm = useConfirm();
    const [homework, setHomework] = useState<Homework[]>([]);
    const [loading, setLoading] = useState(false);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [dueAt, setDueAt] = useState<Date | null>(null);
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    // A file from the Almira is already in storage: only its copy is attached.
    const [stored, setStored] = useState<{ path: string; fileName: string; fileType: string } | null>(null);
    const [picking, setPicking] = useState(false);
    const [creating, setCreating] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const clearForm = () => { setEditingId(null); setTitle(""); setDescription(""); setDueAt(null); setPendingFile(null); setStored(null); };
    const startEdit = (hw: Homework) => { setEditingId(hw.id); setTitle(hw.title); setDescription(hw.description ?? ""); setDueAt(new Date(hw.dueAt)); setPendingFile(null); setStored(null); };
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (opened && classId && token) {
            fetchHomework();
        } else {
            setHomework([]);
            clearForm();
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
            if (editingId) {
                const saved = await apiFetch(`/teacher/homework/${editingId}`, token, {
                    method: "PATCH",
                    body: JSON.stringify({ title: title.trim(), description: description.trim(), dueAt: dueAt.toISOString() }),
                });
                if (!saved.success) throw new Error(saved.error || "Could not save the changes");
                notifications.show({ message: "Homework updated.", color: "teal" });
                clearForm();
                fetchHomework();
                return;
            }
            let fileName: string | undefined;
            let filePath: string | undefined;
            let fileType: string | undefined;

            if (stored) {
                fileName = stored.fileName;
                filePath = stored.path;
                fileType = stored.fileType;
            } else if (pendingFile) {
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
            clearForm();
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Failed", message: err.message, color: "red" });
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async (homeworkId: string) => {
        if (!(await confirm({ title: "Delete homework", message: "Delete this homework? Student submissions will be removed too.", confirmLabel: "Delete homework" }))) return;
        try {
            await apiFetch(`/teacher/homework/${homeworkId}`, token!, { method: "DELETE" });
            if (homeworkId === editingId) clearForm();
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Failed to delete homework", color: "red" });
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Homework" size="lg">
            <div className="flex flex-col gap-7">
                <section aria-label="Assign new homework">
                    <h3 className="pb-2 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">{editingId ? "Edit homework" : "Assign new"}</h3>
                    <div className="flex flex-col gap-3 pt-3">
                        <TextInput label="Title" required placeholder="e.g. Chapter 4 practice problems" value={title} onChange={setTitle} />
                        <Textarea label="Instructions (optional)" placeholder="What should students do?" value={description} onChange={setDescription} minRows={2} />
                        <DateTimeInput label="Due date & time" placeholder="Pick due date and time" value={dueAt} onChange={setDueAt} clearable />
                        {!editingId && <div className="flex items-center justify-between gap-2">
                            <input ref={fileInputRef} type="file" accept={ACCEPT} style={{ display: "none" }} onChange={(e) => { setPendingFile(e.target.files?.[0] || null); setStored(null); }} />
                            <Button size="xs" variant="light" leftSection={<Upload1 size={14} />} onClick={() => fileInputRef.current?.click()}>
                                {pendingFile?.name ?? stored?.fileName ?? "Attach a file (optional)"}
                            </Button>
                            {!pendingFile && !stored && <Button size="xs" variant="light" className="mr-auto" onClick={() => setPicking(true)}>From Almira</Button>}
                            {(pendingFile || stored) && (
                                <button type="button" onClick={() => { setPendingFile(null); setStored(null); }} aria-label="Remove file" className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                                    <Trash1 size={14} />
                                </button>
                            )}
                        </div>}
                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                            {editingId && <Button variant="outline" color="gray" onClick={clearForm}>Cancel</Button>}
                            <Button onClick={handleCreate} loading={creating}>{editingId ? "Save changes" : "Assign homework"}</Button>
                        </div>
                    </div>
                </section>

                <section aria-label="Assigned homework">
                    <h3 className="pb-2 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">Assigned ({homework.length})</h3>
                    {loading ? (
                        <div className="flex justify-center py-4">
                            <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                        </div>
                    ) : homework.length === 0 ? (
                        <p className="py-4 text-sm text-slate-400">No homework assigned for this class yet.</p>
                    ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {homework.map((hw) => (
                                <li key={hw.id} className="flex items-center gap-3 py-3">
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{hw.title}</p>
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            Due {new Date(hw.dueAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        {hw.isPastDue && <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white bg-red-600">Closed</span>}
                                        <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white bg-[#11224E]">{hw.submissionCount ?? 0} submitted</span>
                                    </div>
                                    <button type="button" onClick={() => startEdit(hw)} aria-label={`Edit ${hw.title}`} className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0">
                                        <Pencil1 size={16} />
                                    </button>
                                    <button type="button" onClick={() => handleDelete(hw.id)} aria-label={`Delete ${hw.title}`} className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 shrink-0">
                                        <Trash1 size={16} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
            {picking && <AlmiraPicker title="Attach from your Almira" description="Students get a copy, so changing or deleting your file does not affect the homework." onClose={() => setPicking(false)}
                onPick={async (f) => {
                    try { setStored(await apiFetch(`/almira/${f.id}/copy`, token!, { method: "POST", body: JSON.stringify({ for: "HOMEWORK" }) })); setPendingFile(null); setPicking(false); }
                    catch (err: any) { notifications.show({ message: err.message, color: "red" }); }
                }} />}
        </Modal>
    );
}
