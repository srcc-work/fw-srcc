"use client";

import { AlmiraPicker } from "@/components/almira/AlmiraPicker";
import { Modal } from "@/components/ui/Modal";
import { Textarea, Select } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Trash1, Upload1 } from "@tailgrids/icons";
import { FileText } from "@tailgrids/icons";
import { useState, useEffect, useRef } from "react";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

export function AgendaModal({
    opened,
    onClose,
    value,
    onChange,
    onSave,
    saving,
    classId,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    value: string;
    onChange: (value: string) => void;
    onSave: () => void;
    saving: boolean;
    classId?: string;
    token?: string;
}) {
    const notifications = useNotifications();
    const confirm = useConfirm();
    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [picking, setPicking] = useState(false);
    const [topics, setTopics] = useState<{ id: string; title: string }[]>([]);
    const [uploadTopicId, setUploadTopicId] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (opened && classId && token) {
            fetchNotes();
            fetchTopics();
        } else {
            setNotes([]);
            setTopics([]);
        }
    }, [opened, classId, token]);

    const fetchTopics = async () => {
        try {
            const data = await apiFetch(`/classes/${classId}/topics`, token!);
            if (data.success) setTopics(data.topics);
        } catch (err: any) {
            console.error(err);
        }
    };

    const fetchNotes = async () => {
        setLoadingNotes(true);
        try {
            const data = await apiFetch(`/classes/${classId}/notes`, token!);
            if (data.success) {
                setNotes(data.notes);
            }
        } catch (err: any) {
            console.error(err);
        } finally {
            setLoadingNotes(false);
        }
    };

    const handleUpload = async (file: File | null | undefined) => {
        if (!file || !classId || !token) return;
        setUploading(true);
        try {
            // 1. Get upload URL
            const urlData = await apiFetch(`/teacher/classes/${classId}/notes/upload-url`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name })
            });

            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");

            // 2. Upload file
            const uploadRes = await fetch(urlData.signedUrl, {
                method: "PUT",
                body: file,
            });

            if (!uploadRes.ok) throw new Error("Failed to upload file");

            // 3. Create note record. Store the private object path, not the
            // signed-upload response's publicUrl - that's a raw Supabase
            // Storage URL, and the bucket is private (see storageUrl.ts). The
            // path is resolved to a short-lived signed URL server-side on
            // every read (see getClassNotes/viewClassNote).
            const noteData = await apiFetch(`/teacher/classes/${classId}/notes`, token, {
                method: "POST",
                body: JSON.stringify({
                    fileName: file.name,
                    fileUrl: urlData.path,
                    fileType: file.type || "application/octet-stream",
                    topicId: uploadTopicId || undefined,
                })
            });

            if (!noteData.success) throw new Error(noteData.error || "Failed to create note");

            notifications.show({ title: "Success", message: "Note attached and students notified.", color: "teal" });
            setUploadTopicId(null);
            fetchNotes();
        } catch (err: any) {
            notifications.show({ title: "Upload Failed", message: err.message, color: "red" });
        } finally {
            setUploading(false);
        }
    };

    /** Attaches a copy of a file that is already in the Almira. */
    const attachFromAlmira = async (file: { id: string }) => {
        if (!classId || !token) return;
        try {
            const copy = await apiFetch(`/almira/${file.id}/copy`, token, { method: "POST", body: JSON.stringify({ for: "CLASS_NOTE" }) });
            await apiFetch(`/teacher/classes/${classId}/notes`, token, { method: "POST", body: JSON.stringify({ fileName: copy.fileName, fileUrl: copy.path, fileType: copy.fileType, topicId: uploadTopicId || undefined }) });
            notifications.show({ message: "Note attached and students notified.", color: "teal" });
            setPicking(false);
            setUploadTopicId(null);
            fetchNotes();
        } catch (err: any) { notifications.show({ title: "Could not attach the file", message: err.message, color: "red" }); }
    };

    const handleDelete = async (noteId: string) => {
        if (!(await confirm({ title: "Delete note", message: "Delete this note? Students will no longer see it.", confirmLabel: "Delete note" }))) return;
        try {
            await apiFetch(`/teacher/classes/${classId}/notes/${noteId}`, token!, { method: "DELETE" });
            fetchNotes();
        } catch (err: any) {
            notifications.show({ title: "Error", message: "Failed to delete note", color: "red" });
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title="Session agenda and notes"
            size="lg"
        >
            <div className="flex flex-col gap-6">
                <section aria-label="Agenda">
                    <h3 className="pb-2 mb-3 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500">Agenda</h3>
                    <Textarea
                        placeholder="Enter class agenda or focus topics..."
                        value={value}
                        onChange={onChange}
                        minRows={3}
                    />
                </section>

                <section aria-label="Documents">
                    <div className="flex items-center justify-between gap-2 pb-2 mb-1 border-b border-slate-200 dark:border-slate-800">
                        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Documents ({notes.length})</h3>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="application/pdf,.doc,.docx,.ppt,.pptx,image/*"
                            style={{ display: "none" }}
                            onChange={(e) => handleUpload(e.target.files?.[0])}
                        />
                        <Button size="xs" variant="light" className="ml-auto" onClick={() => setPicking(true)}>From Almira</Button>
                        <Button size="xs" variant="light" leftSection={<Upload1 size={14} />} loading={uploading} onClick={() => fileInputRef.current?.click()}>
                            Upload
                        </Button>
                    </div>
                    {topics.length > 0 && (
                        <div className="py-2">
                            <Select
                                placeholder="Tag next upload to a topic (optional)"
                                value={uploadTopicId}
                                onChange={setUploadTopicId}
                                data={topics.map((t) => ({ value: t.id, label: t.title }))}
                                clearable
                            />
                        </div>
                    )}
                    <p className="py-1 text-xs text-slate-500">
                        Student resources are grouped by the topic you tag - leave blank to file under "Uncategorized".
                    </p>

                    {loadingNotes ? (
                        <div className="flex justify-center py-4">
                            <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                        </div>
                    ) : notes.length === 0 ? (
                        <p className="py-4 text-sm text-slate-400">No documents attached.</p>
                    ) : (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                            {notes.map((note) => (
                                <li key={note.id} className="flex items-center gap-3 py-2.5">
                                    <FileText size={18} className="text-slate-400 shrink-0" />
                                    <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-200">{note.fileName}</span>
                                    <a href={note.url} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-bold text-[#11224E] dark:text-white hover:text-[#F87B1B]">
                                        View
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => handleDelete(note.id)}
                                        aria-label={`Delete ${note.fileName}`}
                                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 shrink-0"
                                    >
                                        <Trash1 size={16} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <div className="flex justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={onSave} loading={saving}>Save agenda</Button>
                </div>
            </div>
            {picking && <AlmiraPicker title="Attach from your Almira" onPick={attachFromAlmira} onClose={() => setPicking(false)} />}
        </Modal>
    );
}
