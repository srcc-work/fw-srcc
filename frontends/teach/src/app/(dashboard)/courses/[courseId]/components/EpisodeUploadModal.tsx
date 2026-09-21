"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, Textarea } from "@/components/ui/FormFields";
import { UploadCloud, FileVideo, Trash1 } from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";

export function EpisodeUploadModal({
    opened,
    onClose,
    token,
    moduleId,
    onUploaded,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    moduleId: string | null;
    onUploaded: () => void;
}) {
    const notifications = useNotifications();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [progress, setProgress] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const reset = () => {
        setFile(null);
        setTitle("");
        setDescription("");
        setProgress(null);
    };

    const handleClose = () => {
        if (saving) return;
        reset();
        onClose();
    };

    const uploadWithProgress = (url: string, body: File) =>
        new Promise<void>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("PUT", url);
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
            };
            xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Upload failed")));
            xhr.onerror = () => reject(new Error("Upload failed"));
            xhr.send(body);
        });

    const getVideoDuration = (f: File) =>
        new Promise<number | undefined>((resolve) => {
            const video = document.createElement("video");
            video.preload = "metadata";
            video.onloadedmetadata = () => {
                URL.revokeObjectURL(video.src);
                resolve(Number.isFinite(video.duration) ? Math.round(video.duration) : undefined);
            };
            video.onerror = () => resolve(undefined);
            video.src = URL.createObjectURL(f);
        });

    const handleUpload = async () => {
        if (!moduleId || !file || !title.trim()) {
            notifications.show({ title: "Missing info", message: "Pick a video file and give the episode a title.", color: "gray" });
            return;
        }
        setSaving(true);
        setProgress(0);
        try {
            const urlData = await apiFetch(`/course-modules/${moduleId}/episodes/upload-url`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");

            await uploadWithProgress(urlData.uploadUrl, file);
            const durationSeconds = await getVideoDuration(file);

            const data = await apiFetch(`/course-modules/${moduleId}/episodes`, token, {
                method: "POST",
                body: JSON.stringify({
                    title: title.trim(),
                    description: description.trim() || undefined,
                    videoPath: urlData.path,
                    durationSeconds,
                }),
            });
            if (!data.success) throw new Error(data.error || "Failed to save episode");

            notifications.show({ title: "Uploaded", message: "Episode added to the module.", color: "teal" });
            reset();
            onUploaded();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Upload failed", message: err.message, color: "red" });
        } finally {
            setSaving(false);
            setProgress(null);
        }
    };

    return (
        <Modal opened={opened} onClose={handleClose} title="Add an episode" size="md">
            <div className="flex flex-col gap-4">
                <TextInput label="Title" required placeholder="e.g. Introduction to Ledgers" value={title} onChange={setTitle} disabled={saving} />
                <Textarea label="Description (optional)" placeholder="What does this episode cover?" value={description} onChange={setDescription} minRows={2} />

                <div>
                    <label className="block text-sm font-medium mb-1.5 text-slate-700 dark:text-slate-300">Video file</label>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="video/mp4,video/webm,.mov,.m4v"
                        className="hidden"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                    />
                    {file ? (
                        <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2.5">
                            <FileVideo size={18} className="text-[#11224E] dark:text-slate-300 shrink-0" />
                            <span className="text-sm truncate flex-1">{file.name}</span>
                            {!saving && (
                                <button type="button" onClick={() => setFile(null)} aria-label="Remove file">
                                    <Trash1 size={15} className="text-slate-400" />
                                </button>
                            )}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-6 text-slate-500 hover:border-[#11224E]/40"
                        >
                            <UploadCloud size={22} />
                            <span className="text-xs font-medium">MP4, WEBM, MOV, or M4V</span>
                        </button>
                    )}
                </div>

                {progress !== null && (
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-[#11224E] transition-all" style={{ width: `${progress}%` }} />
                    </div>
                )}

                <div className="flex items-center justify-end gap-2 mt-1">
                    <Button variant="light" color="gray" onClick={handleClose} disabled={saving}>Cancel</Button>
                    <Button loading={saving} onClick={handleUpload}>Upload episode</Button>
                </div>
            </div>
        </Modal>
    );
}
