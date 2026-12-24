"use client";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Textarea, Select } from "@/components/ui/FormFields";
import { Chip, REGISTRATION_STATUS_TONE } from "@/components/ui/Chip";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import type { Registration } from "./RegistrationRow";

import { AdmissionSummary } from "./AdmissionSummary";

interface BatchOption {
    id: string;
    name: string;
    sectionName: string;
    maxStudents: number;
    studentCount: number;
}

export function ReviewRegistrationModal({
    registration,
    token,
    onClose,
    onUpdated,
}: {
    registration: Registration | null;
    token: string;
    onClose: () => void;
    onUpdated: () => void;
}) {
    const notifications = useNotifications();
    const [reviewNote, setReviewNote] = useState("");
    const [rejectReason, setRejectReason] = useState<string | null>(null);
    const [batchOptions, setBatchOptions] = useState<BatchOption[]>([]);
    const [loadingBatches, setLoadingBatches] = useState(false);
    const [assignedBatchId, setAssignedBatchId] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);

    const REJECT_REASONS = [
        { value: "capacity", label: "Section is full" },
        { value: "documents", label: "Incomplete / invalid documents" },
        { value: "duplicate", label: "Duplicate application" },
        { value: "fee", label: "Registration fee not confirmed" },
        { value: "other", label: "Other (see note)" },
    ];

    useEffect(() => {
        if (!registration || registration.status !== "PENDING_APPROVAL" || !token) return;
        setReviewNote("");
        setAssignedBatchId(null);
        setLoadingBatches(true);
        apiFetch(`/admin/registrations/${registration.id}/batch-options`, token)
            .then((data) => {
                if (data.success) {
                    setBatchOptions(data.batches);
                    // Backend already scopes these to the cohort the student
                    // picked during self-serve enrollment - if only one
                    // section exists there's nothing left for admin to
                    // decide, so prefill it instead of making them pick
                    // blind.
                    if (data.batches.length === 1) setAssignedBatchId(data.batches[0].id);
                }
            })
            .catch((err) => console.error(err))
            .finally(() => setLoadingBatches(false));
    }, [registration, token]);

    if (!registration) return null;

    const decide = async (decision: "APPROVED" | "REJECTED") => {
        if (decision === "APPROVED" && !assignedBatchId) {
            notifications.show({ title: "Pick a section", message: "Choose which section to place this student in.", color: "gray" });
            return;
        }
        if (decision === "REJECTED" && !rejectReason) {
            notifications.show({ title: "Pick a reason", message: "Choose why this application is being rejected.", color: "gray" });
            return;
        }
        setBusy(decision);
        try {
            const reasonLabel = decision === "REJECTED" ? REJECT_REASONS.find((r) => r.value === rejectReason)?.label : undefined;
            const combinedNote = decision === "REJECTED" && reasonLabel
                ? [reasonLabel, reviewNote.trim()].filter(Boolean).join(" - ")
                : reviewNote.trim() || undefined;
            const res = await apiFetch(`/admin/registrations/${registration.id}/review`, token, {
                method: "PATCH",
                body: JSON.stringify({ decision, reviewNote: combinedNote, assignedBatchId: decision === "APPROVED" ? assignedBatchId : undefined }),
            });
            if (!res.success) throw new Error(res.error || "Failed to update registration");
            notifications.show({
                title: decision === "APPROVED" ? "Account created" : "Rejected",
                message: decision === "APPROVED" ? `${registration.fullName} was invited to set up their account.` : `Registration rejected.`,
                color: decision === "APPROVED" ? "teal" : "red",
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
        <Modal opened={!!registration} onClose={onClose} title={registration.fullName} size="lg" placement="drawer">
            <div className="flex flex-col gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                    <Chip tone={REGISTRATION_STATUS_TONE[registration.status] ?? "neutral"}>{registration.status.replace(/_/g, " ")}</Chip>
                    <span className="text-xs text-slate-500">{registration.email}{registration.phone ? ` · ${registration.phone}` : ""}</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div>
                        <p className="text-xs text-slate-500">Grade</p>
                        <p className="font-normal">{registration.grade || "-"}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Selected class</p>
                        <p className="font-normal">{registration.cohortName || "-"}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Registration fee</p>
                        <p className="font-normal">₹{registration.registrationFeeAmount.toLocaleString("en-IN")}{registration.regFeePaidAt ? " · paid" : ""}</p>
                    </div>
                    <div>
                        <p className="text-xs text-slate-500">Applied</p>
                        <p className="font-normal">{new Date(registration.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                    </div>
                </div>

                <AdmissionSummary details={registration.admissionDetails} />

                {registration.status === "PENDING_APPROVAL" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-lg border p-2.5 flex flex-col gap-2.5" style={{ borderColor: "var(--border)" }}>
                            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Approve</p>
                            <Select
                                label="Assign to batch"
                                required
                                placeholder={loadingBatches ? "Loading batches..." : "Select a batch"}
                                value={assignedBatchId}
                                onChange={setAssignedBatchId}
                                disabled={loadingBatches}
                                data={batchOptions.map((b) => ({
                                    value: b.id,
                                    label: `${b.name}${b.sectionName ? ` - ${b.sectionName}` : ""} (${b.studentCount}/${b.maxStudents})`,
                                }))}
                            />
                            {!loadingBatches && batchOptions.length === 0 && (
                                <p className="text-xs text-slate-500 -mt-2">No batches exist yet for this class - create one on the Batches page first.</p>
                            )}
                            <div className="flex justify-end">
                                <Button size="sm" color="primary" loading={busy === "APPROVED"} onClick={() => decide("APPROVED")}>Approve &amp; Create Account</Button>
                            </div>
                        </div>

                        <div className="rounded-lg border p-2.5 flex flex-col gap-2.5" style={{ borderColor: "var(--border)" }}>
                            <p className="text-xs font-semibold text-red-600 dark:text-red-400">Reject</p>
                            <Select
                                label="Reason"
                                required
                                placeholder="Select a reason"
                                value={rejectReason}
                                onChange={setRejectReason}
                                data={REJECT_REASONS}
                            />
                            <div className="flex justify-end">
                                <Button size="sm" variant="outline" color="red" loading={busy === "REJECTED"} onClick={() => decide("REJECTED")}>Reject</Button>
                            </div>
                        </div>

                        <Textarea className="sm:col-span-2" label="Review note (optional)" placeholder="Internal note about this decision..." minRows={3} value={reviewNote} onChange={setReviewNote} />
                    </div>
                ) : registration.status === "APPROVED" ? (
                    <div className="rounded-lg p-3 bg-emerald-600 text-white text-sm">
                        Account created - invite email sent.
                        {registration.reviewNote && <p className="mt-1 opacity-90">{registration.reviewNote}</p>}
                    </div>
                ) : registration.status === "REJECTED" ? (
                    <div className="rounded-lg p-3 bg-red-600 text-white text-sm">
                        Rejected.
                        {registration.reviewNote && <p className="mt-1 opacity-90">{registration.reviewNote}</p>}
                    </div>
                ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        Still in the self-serve funnel - nothing for admin to do until the applicant pays the registration fee and picks a class.
                    </p>
                )}
            </div>
        </Modal>
    );
}
