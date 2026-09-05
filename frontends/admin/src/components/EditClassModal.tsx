"use client";
import { useEffect, useMemo, useState } from "react";
import {
    Modal,
    TextInput,
    Textarea,
    Select,
    Stack,
    Group,
    Button,
    Text,
    Paper,
    Badge,
    useMantineColorScheme,
} from "@mantine/core";
import { DatePickerInput, TimeInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import { IconCheck, IconLock } from "@tabler/icons-react";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { colors, radii } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// One produced class occurrence, from either the admin schedule list
// (scheduledFor + duration) or the batch timetable endpoint (scheduledDate +
// startTime/endTime + editable flag) — the modal accepts both shapes.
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

// The platform schedules everything in IST wall-clock time (see
// generateBatchSchedule) — derive the IST date/time parts from a stored UTC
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
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [submitting, setSubmitting] = useState(false);

    const [title, setTitle] = useState("");
    const [agenda, setAgenda] = useState("");
    const [date, setDate] = useState<Date | null>(null);
    const [startTime, setStartTime] = useState("");
    const [endTime, setEndTime] = useState("");
    const [teacherId, setTeacherId] = useState<string | null>(null);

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
                icon: <IconCheck size={16} />,
            });
            onSaved();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={<Text fw={700} style={{ color: c.textPrimary }}>Edit Class</Text>}
            radius={radii.lg}
            centered
            styles={{
                content: { backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` },
                header: { backgroundColor: c.surfaceCard, borderBottom: `1px solid ${c.border}` },
            }}
        >
            <Stack gap="md">
                {locked && (
                    <Paper withBorder p="sm" radius={radii.md} style={{ borderColor: c.border, backgroundColor: c.surface }}>
                        <Group gap={8} wrap="nowrap" align="flex-start">
                            <IconLock size={16} color={c.textMuted} style={{ marginTop: 2, flexShrink: 0 }} />
                            <Text size="xs" c="dimmed">
                                {entry?.status === "ACTIVE"
                                    ? "This class is live right now - it can't be rescheduled or reassigned."
                                    : "This class already ran (or has recordings attached). Only the title and agenda can be edited so past recordings stay linked to the correct session."}
                            </Text>
                        </Group>
                    </Paper>
                )}

                <TextInput label="Title" value={title} onChange={(e) => setTitle(e.currentTarget.value)} />

                <DatePickerInput
                    label="Date"
                    value={date as any}
                    onChange={(v) => setDate(v ? new Date(v as any) : null)}
                    disabled={locked}
                    clearable={false}
                />
                <Group grow>
                    <TimeInput
                        label="Start time (IST)"
                        value={startTime}
                        onChange={(e) => setStartTime(e.currentTarget.value)}
                        disabled={locked}
                    />
                    <TimeInput
                        label="End time (IST)"
                        value={endTime}
                        onChange={(e) => setEndTime(e.currentTarget.value)}
                        disabled={locked}
                    />
                </Group>

                <Select
                    label="Teacher"
                    data={teacherOptions}
                    value={teacherId}
                    onChange={setTeacherId}
                    searchable
                    disabled={locked}
                />

                <Textarea
                    label="Agenda"
                    placeholder="Session agenda / notes"
                    autosize
                    minRows={2}
                    value={agenda}
                    onChange={(e) => setAgenda(e.currentTarget.value)}
                />

                {entry?.hasRecording && (
                    <Badge variant="light" color="grape" size="sm" style={{ alignSelf: "flex-start" }}>
                        Has recording
                    </Badge>
                )}

                <Group justify="flex-end">
                    <Button variant="light" color="gray" onClick={onClose} disabled={submitting}>
                        Cancel
                    </Button>
                    <Button color="var(--primary)" loading={submitting} onClick={handleSave}>
                        Save
                    </Button>
                </Group>
            </Stack>
        </Modal>
    );
}
