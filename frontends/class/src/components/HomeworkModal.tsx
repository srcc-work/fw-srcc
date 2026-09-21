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

function Badge({ children, hex, icon }: { children: React.ReactNode; hex: string; icon?: React.ReactNode }) {
    return (
        <span
            className="text-xs font-medium rounded-full px-2.5 py-1 inline-flex items-center gap-1 shrink-0 text-white"
            style={{ backgroundColor: hex }}
        >
            {icon}
            {children}
        </span>
    );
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
        <Modal opened={opened} onClose={onClose} title="Homework" size="lg">
            <div className="min-h-[150px]">
                {loading ? (
                    <div className="flex justify-center items-center h-full py-8">
                        <span className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                    </div>
                ) : error ? (
                    <p className="text-red-600 text-sm text-center py-8">{error}</p>
                ) : homework.length === 0 ? (
                    <p className="text-slate-500 text-sm italic text-center py-8">
                        No homework has been assigned for this class.
                    </p>
                ) : (
                    <div className="flex flex-col gap-4">
                        {homework.map((hw) => {
                            const due = new Date(hw.dueAt);
                            return (
                                <div key={hw.id} className="p-3 rounded-lg border border-[var(--border)]">
                                    <div className="flex items-start justify-between gap-3 flex-nowrap mb-1">
                                        <div style={{ minWidth: 0 }}>
                                            <p className="text-sm font-bold truncate">{hw.title}</p>
                                            {hw.description && (
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{hw.description}</p>
                                            )}
                                        </div>
                                        {hw.ownSubmission ? (
                                            <Badge hex="#0D9488" icon={<Check size={12} />}>Submitted</Badge>
                                        ) : hw.isPastDue ? (
                                            <Badge hex="#DC2626" icon={<ClockThree size={12} />}>Deadline passed</Badge>
                                        ) : (
                                            <Badge hex="#CA8A04" icon={<ClockThree size={12} />}>Pending</Badge>
                                        )}
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                                        Due {due.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} at{" "}
                                        {due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                    </p>

                                    {hw.fileUrl && (
                                        <a
                                            href={hw.fileUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 text-xs font-medium rounded-lg px-2.5 py-1 mb-2"
                                            style={{ backgroundColor: "#11224E", color: "#fff" }}
                                        >
                                            <FileText size={13} />
                                            {hw.fileName || "Assignment file"}
                                        </a>
                                    )}

                                    {hw.ownSubmission ? (
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-xs text-slate-500 dark:text-slate-400">Your submission:</span>
                                            <a
                                                href={hw.ownSubmission.fileUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline"
                                            >
                                                <FileText size={13} />
                                                {hw.ownSubmission.fileName}
                                            </a>
                                        </div>
                                    ) : hw.isPastDue ? (
                                        <p className="text-xs text-red-600 italic">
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
                            );
                        })}
                    </div>
                )}
            </div>
        </Modal>
    );
}
