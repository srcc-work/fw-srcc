"use client";

import { Modal } from "@/components/ui/Modal";
import { FileText } from "@tailgrids/icons";
import { useState, useEffect } from "react";
import { apiFetch } from "@/lib/portal";

export function NotesModal({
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
    const [notes, setNotes] = useState<any[]>([]);
    const [loadingNotes, setLoadingNotes] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (opened && classId && token) {
            fetchNotes();
        } else {
            setNotes([]);
            setError("");
        }
    }, [opened, classId, token]);

    const fetchNotes = async () => {
        setLoadingNotes(true);
        setError("");
        try {
            const data = await apiFetch(`/classes/${classId}/notes`, token!);
            if (data.success) {
                setNotes(data.notes);
            } else {
                setError(data.error || "Failed to load notes");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoadingNotes(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Class Notes & Documents">
            <div className="min-h-[150px]">
                {loadingNotes ? (
                    <div className="flex justify-center items-center h-full py-8">
                        <span className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                    </div>
                ) : error ? (
                    <p className="text-red-600 text-sm text-center py-8">{error}</p>
                ) : notes.length === 0 ? (
                    <p className="text-slate-500 text-sm italic text-center py-8">
                        No documents have been attached to this class by the teacher.
                    </p>
                ) : (
                    <div className="flex flex-col gap-2">
                        {notes.map(note => (
                            <div key={note.id} className="p-2.5 rounded-lg border border-[var(--border)]">
                                <div className="flex items-center justify-between gap-3 flex-nowrap">
                                    <div className="flex items-center gap-3 flex-nowrap overflow-hidden">
                                        <FileText size={20} className="text-[#F87B1B] shrink-0" />
                                        <span className="text-sm truncate">{note.fileName}</span>
                                    </div>
                                    <a
                                        href={note.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs font-medium rounded-lg px-2.5 py-1 shrink-0"
                                        style={{ backgroundColor: "#11224E", color: "#fff" }}
                                    >
                                        View
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </Modal>
    );
}
