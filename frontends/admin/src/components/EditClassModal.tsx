"use client";
import { useEffect, useMemo, useState } from "react";
import { Locked3 } from "@tailgrids/icons";
import useSWR from "swr";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, Textarea, Select, DateInput } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { fmtDateTime } from "@/lib/format";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// One produced class occurrence, from either the admin schedule list
// (scheduledFor + duration) or the batch timetable endpoint (scheduledDate +
// startTime/endTime + editable flag) - the modal accepts both shapes.
export interface EditableClassEntry {
    classId: string;
    timetableId?: string;
    title: string;
    status: string;
    teacherName?: string | null;
    scheduledFor?: string | null;
    scheduledDate?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    duration?: number | null;
    teacherId?: string | null;
    agenda?: string | null;
    hasRecording?: boolean;
    editable?: boolean;
}

interface EditClassModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    entry: EditableClassEntry | null;
    onSaved: () => void;
}

function TimeInput({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
    return (
        <div className="flex-1">
            <span className="block text-sm font-medium mb-1.5">{label}</span>
            <input
                type="time"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                disabled={disabled}
                className="w-full h-10 px-3 rounded-lg text-sm outline-none"
                style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-primary)", opacity: disabled ? 0.6 : 1 }}
            />
        </div>
    );
}

// The platform schedules everything in IST wall-clock time (see
// generateBatchSchedule) - derive the IST date/time parts from a stored UTC
// instant so what the admin sees here matches what students were told.
function istParts(iso: string): { date: string; time: string } {
    const shifted = new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString();
    return { date: shifted.substring(0, 10), time: shifted.substring(11, 16) };
}

function addMinutes(hhmm: string, minutes: number): string {
    const [h, m] = hhmm.split(":").map(Number);
    const total = (h * 60 + m + minutes) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function EditClassModal({ opened, onClose, token, entry, onSaved }: EditClassModalProps) {
    const notifications = useNotifications();
    const [submitting, setSubmitting] = useState(false);

    const [title, setTitle] = useState("");
    const [agenda, setAgenda] = useState("");
    const [date, setDate] = useState<Date | null>(null);
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [teacherId, setTeacherId] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [reason, setReason] = useState("");

    const { data: teachersData } = useSWR(
        opened && token ? ["/admin/teachers-directory", token] : null,
        swrFetcher,
    );
    const teacherOptions = useMemo(
        () => (teachersData?.teachers || []).map((t: any) => ({ value: t.id, label: `${t.fullName} [${shortId(t.id)}]` })),
        [teachersData],
    );

    const locked =
        !!entry &&
        (entry.editable === false ||
            entry.hasRecording === true ||
            entry.status === "COMPLETED" ||
            entry.status === "ACTIVE");

    useEffect(() => {
        setCancelling(false);
        setReason("");
        if (!opened || !entry) return;
        setTitle(entry.title || "");
        setAgenda(entry.agenda || "");
        const baseIso = entry.scheduledDate || entry.scheduledFor;
        if (baseIso) {
            const { date: d, time } = istParts(baseIso);
            setDate(new Date(`${d}T00:00:00`));
            const start = (entry.startTime || time).substring(0, 5);
            setStartTime(start);
            setEndTime(
                (entry.endTime || addMinutes(start, entry.duration || 60)).substring(0, 5),
            );
        } else {
            setDate(null);
            setStartTime("");
            setEndTime("");
        }
        setTeacherId(entry.teacherId || null);
    }, [opened, entry?.classId]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleSave = async () => {
        if (!entry) return;
        setSubmitting(true);
        try {
            const payload: Record<string, any> = { title, agenda };
            if (!locked) {
                if (date) {
                    const d = date instanceof Date ? date : new Date(date as any);
                    payload.scheduledDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
                }
                if (startTime) payload.startTime = startTime;
                if (endTime) payload.endTime = endTime;
                if (teacherId) payload.teacherId = teacherId;
            }
            await apiFetch(`/admin/classes/${entry.classId}`, token, {
                method: "PATCH",
                body: JSON.stringify(payload),
            });
            notifications.show({
                title: "Class updated",
                message: locked
                    ? "Title/agenda saved. Schedule and recordings were left untouched."
                    : "The class was updated and enrolled students were notified.",
                color: "teal",
            });
            onSaved();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    const startsAt = entry?.scheduledDate || entry?.scheduledFor;
    const canCancel = !locked && !!startsAt && new Date(startsAt) > new Date();

    const handleCancelClass = async () => {
        if (!entry) return;
        setSubmitting(true);
        try {
            await apiFetch(`/admin/classes/${entry.classId}/cancel`, token, { method: "POST", body: JSON.stringify({ reason }) });
            notifications.show({ title: "Class cancelled", message: "Students and the teacher have been told.", color: "teal" });
            onSaved();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Class not cancelled", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    if (cancelling && entry && startsAt) return (
        <Modal opened={opened} onClose={onClose} title="Cancel class" size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="text-sm">
                    <p className="font-semibold">{entry.title}</p>
                    <p>{fmtDateTime(startsAt)}{entry.teacherName ? `, ${entry.teacherName}` : ""}</p>
                </div>
                <p className="text-sm">The class is removed from every timetable, and the students and teacher are told. This cannot be undone. If you later change this batch&apos;s weekly timings, its upcoming classes are made again, including this one.</p>
                <Textarea label="Reason" placeholder="Students and the teacher will see this" minRows={2} value={reason} onChange={setReason} />
                <div className="screen-actions">
                    <Button variant="outline" color="gray" onClick={() => setCancelling(false)} disabled={submitting}>Keep class</Button>
                    <Button color="red" loading={submitting} disabled={!reason.trim()} onClick={handleCancelClass}>Cancel class</Button>
                </div>
            </div>
        </Modal>
    );

    return (
        <Modal opened={opened} onClose={onClose} title="Edit class" size="md" placement="drawer">
            <div className="flex flex-col gap-4">
                {locked && (
                    <div className="rounded-lg border p-3" style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}>
                        <div className="flex items-start gap-2">
                            <Locked3 size={16} className="shrink-0 mt-0.5 text-slate-500" />
                            <p className="text-xs text-slate-500">
                                {entry?.status === "ACTIVE"
                                    ? "This class is live right now - it can't be rescheduled or reassigned."
                                    : "This class already ran (or has recordings attached). Only the title and agenda can be edited so past recordings stay linked to the correct session."}
                            </p>
                        </div>
                    </div>
                )}

                <TextInput label="Title" value={title} onChange={setTitle} />

                <DateInput
                    label="Date"
                    value={date}
                    onChange={setDate}
                    disabled={locked}
                />
                <div className="flex gap-3">
                    <TimeInput label="Start time (IST)" value={startTime} onChange={setStartTime} disabled={locked} />
                    <TimeInput label="End time (IST)" value={endTime} onChange={setEndTime} disabled={locked} />
                </div>

                <Select
                    label="Teacher"
                    data={teacherOptions}
                    value={teacherId}
                    onChange={setTeacherId}
                    disabled={locked}
                />

                <Textarea
                    label="Agenda"
                    placeholder="Session agenda / notes"
                    minRows={2}
                    value={agenda}
                    onChange={setAgenda}
                />

                {entry?.hasRecording && (
                    <span
                        className="inline-flex self-start items-center rounded-full bg-[#F87B1B] px-2.5 py-0.5 text-xs font-semibold text-white"
                    >
                        Has recording
                    </span>
                )}

                <div className="screen-actions">
                    <Button variant="outline" color="gray" onClick={onClose} disabled={submitting}>
                        Close
                    </Button>
                    {canCancel && <Button variant="outline" color="red" onClick={() => setCancelling(true)} disabled={submitting}>Cancel class</Button>}
                    <Button loading={submitting} onClick={handleSave}>
                        Save
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
