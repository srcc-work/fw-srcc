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
        <Modal opened={opened} onClose={onClose} title="Class notes and documents">
            <div className="min-h-[150px]">
                {loadingNotes ? (
                    <div className="flex justify-center items-center h-full py-8">
                        <span className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                    </div>
                ) : error ? (
                    <p className="text-red-600 text-sm text-center py-8">{error}</p>
                ) : notes.length === 0 ? (
                    <p className="text-slate-500 text-sm italic text-center py-8">
                        No documents have been attached to this class by the teacher.
                    </p>
                ) : (
                    <ul className="-mx-6 divide-y divide-slate-100 dark:divide-slate-800">
                        {notes.map((note) => (
                            <li key={note.id} className="flex items-center justify-between gap-4 px-6 py-3">
                                <span className="flex min-w-0 items-center gap-3">
                                    <FileText size={18} className="shrink-0 text-slate-400" />
                                    <span className="truncate text-sm text-slate-900 dark:text-white">{note.fileName}</span>
                                </span>
                                <a
                                    href={note.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="shrink-0 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]"
                                >
                                    Open
                                </a>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Modal>
    );
}
