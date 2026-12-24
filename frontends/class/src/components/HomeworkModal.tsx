"use client";

import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FileText, Upload1, Check, ClockThree } from "@tailgrids/icons";
import { useState, useEffect, useRef } from "react";
import { useNotifications } from "@/lib/toast";
import { apiFetch, getApiBaseUrl } from "@/lib/portal";

const ACCEPT = "application/pdf,.doc,.docx,.ppt,.pptx,image/*";

interface Homework {
    id: string;
    title: string;
    description: string | null;
    fileName: string | null;
    fileUrl: string | null;
    dueAt: string;
    isPastDue: boolean;
    ownSubmission: { id: string; fileName: string; fileUrl: string; submittedAt: string } | null;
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
    const [error, setError] = useState("");
    const [submittingId, setSubmittingId] = useState<string | null>(null);
    const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

    useEffect(() => {
        if (opened && classId && token) {
            fetchHomework();
        } else {
            setHomework([]);
            setError("");
        }
    }, [opened, classId, token]);

    const fetchHomework = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await apiFetch(`/classes/${classId}/homework`, token!);
            if (data.success) {
                setHomework(data.homework);
            } else {
                setError(data.error || "Failed to load homework");
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (hw: Homework, file: File | null) => {
        if (!file || !token) return;
        setSubmittingId(hw.id);
        try {
            const urlData = await apiFetch(`/student/homework/${hw.id}/upload-url`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");

            const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: file });
            if (!uploadRes.ok) throw new Error("Failed to upload file");

            const submitData = await apiFetch(`/student/homework/${hw.id}/submit`, token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name, filePath: urlData.path, fileType: file.type }),
            });
            if (!submitData.success) throw new Error(submitData.error || "Failed to submit homework");

            notifications.show({ title: "Submitted", message: "Your homework has been submitted.", color: "teal" });
            fetchHomework();
        } catch (err: any) {
            notifications.show({ title: "Submission failed", message: err.message, color: "red" });
        } finally {
            setSubmittingId(null);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Homework" size="md">
            <div className="min-h-[150px]">
                {loading ? (
                    <div className="flex justify-center items-center h-full py-8">
                        <span className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                    </div>
                ) : error ? (
                    <p className="text-red-600 text-sm text-center py-8">{error}</p>
                ) : homework.length === 0 ? (
                    <p className="text-slate-500 text-sm italic text-center py-8">
                        No homework has been assigned for this class.
                    </p>
                ) : (
                    <ul className="-mx-6 divide-y divide-slate-200 dark:divide-slate-800">
                        {homework.map((hw) => {
                            const due = new Date(hw.dueAt);
                            const state = hw.ownSubmission
                                ? { label: "Submitted", color: "#11224E", icon: <Check size={12} /> }
                                : hw.isPastDue
                                  ? { label: "Deadline passed", color: "#DC2626", icon: <ClockThree size={12} /> }
                                  : { label: "Pending", color: "#CA8A04", icon: <ClockThree size={12} /> };
                            return (
                                <li key={hw.id} className="px-6 py-5">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-[#11224E] dark:text-white">{hw.title}</p>
                                            {hw.description && <p className="mt-0.5 text-xs text-slate-500">{hw.description}</p>}
                                        </div>
                                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold" style={{ color: state.color }}>
                                            {state.icon}
                                            {state.label}
                                        </span>
                                    </div>
                                    <p className="mt-2 text-xs text-slate-500">
                                        Due {due.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} at{" "}
                                        {due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                    </p>

                                    {hw.fileUrl && (
                                        <a
                                            href={hw.fileUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]"
                                        >
                                            <FileText size={13} />
                                            {hw.fileName || "Assignment file"}
                                        </a>
                                    )}

                                    <div className="mt-3">
                                        {hw.ownSubmission ? (
                                            <p className="text-xs text-slate-500">
                                                Your submission:{" "}
                                                <a
                                                    href={hw.ownSubmission.fileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 font-semibold text-[#11224E] hover:underline dark:text-white"
                                                >
                                                    <FileText size={13} />
                                                    {hw.ownSubmission.fileName}
                                                </a>
                                            </p>
                                        ) : hw.isPastDue ? (
                                            <p className="text-xs text-red-600">
                                                Submission window closed - you can no longer upload for this homework.
                                            </p>
                                        ) : (
                                            <>
                                                <input
                                                    ref={(el) => { fileInputRefs.current[hw.id] = el; }}
                                                    type="file"
                                                    accept={ACCEPT}
                                                    className="hidden"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0] || null;
                                                        handleSubmit(hw, file);
                                                        e.target.value = "";
                                                    }}
                                                />
                                                <Button
                                                    size="xs"
                                                    leftSection={<Upload1 size={13} />}
                                                    loading={submittingId === hw.id}
                                                    onClick={() => fileInputRefs.current[hw.id]?.click()}
                                                >
                                                    Submit homework
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Modal>
    );
}
