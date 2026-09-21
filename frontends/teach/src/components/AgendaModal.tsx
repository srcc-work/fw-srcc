"use client";

import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Trash1, Upload1 } from "@tailgrids/icons";
import { FileText } from "@tailgrids/icons";
import { useState, useEffect, useRef } from "react";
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
    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (opened && classId && token) {
            fetchNotes();
        } else {
            setNotes([]);
        }
    }, [opened, classId, token]);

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
                    fileType: file.type || "application/octet-stream"
                })
            });

            if (!noteData.success) throw new Error(noteData.error || "Failed to create note");

            notifications.show({ title: "Success", message: "Note attached and students notified.", color: "teal" });
            fetchNotes();
        } catch (err: any) {
            notifications.show({ title: "Upload Failed", message: err.message, color: "red" });
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (noteId: string) => {
        if (!confirm("Are you sure you want to delete this note?")) return;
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
            title={<span className="font-bold">Session Agenda & Notes</span>}
            size="lg"
        >
            <div className="flex flex-col gap-4">
                <Textarea
                    label="Agenda Text"
                    placeholder="Enter class agenda or focus topics..."
                    value={value}
                    onChange={onChange}
                    minRows={3}
                />

                <div>
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium">Attached Documents & Notes</span>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="application/pdf,.doc,.docx,.ppt,.pptx,image/*"
                            style={{ display: "none" }}
                            onChange={(e) => handleUpload(e.target.files?.[0])}
                        />
                        <Button
                            size="xs"
                            variant="light"
                            leftSection={<Upload1 size={14} />}
                            loading={uploading}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            Upload Document
                        </Button>
                    </div>

                    {loadingNotes ? (
                        <div className="flex justify-center py-4">
                            <div className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                        </div>
                    ) : notes.length === 0 ? (
                        <p className="text-sm italic text-slate-500">No documents attached.</p>
                    ) : (
                        <div className="flex flex-col gap-2">
                            {notes.map((note) => (
                                <div key={note.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                                    <div className="flex items-center justify-between gap-2 flex-nowrap">
                                        <div className="flex items-center gap-2.5 flex-nowrap overflow-hidden">
                                            <FileText size={20} className="text-gray-500 shrink-0" />
                                            <span className="text-sm truncate">{note.fileName}</span>
                                        </div>
                                        <div className="flex items-center gap-2 flex-nowrap shrink-0">
                                            <a
                                                href={note.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center justify-center rounded-lg text-xs font-medium px-3 py-1.5"
                                                style={{ backgroundColor: "#11224E", color: "#fff" }}
                                            >
                                                View
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(note.id)}
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                                            >
                                                <Trash1 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <Button fullWidth className="mt-2" onClick={onSave} loading={saving}>
                    Save Agenda
                </Button>
            </div>
        </Modal>
    );
}
