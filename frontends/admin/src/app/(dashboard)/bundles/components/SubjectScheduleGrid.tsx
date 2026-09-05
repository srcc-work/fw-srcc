"use client";
import { Box, Group, Select, ActionIcon, Button, Text, Stack, useMantineColorScheme } from "@mantine/core";
import { TimeInput } from "@mantine/dates";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { colors, radii } from "@/theme/tokens";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const DAY_LABELS: Record<string, string> = {
    monday: "Monday",
    tuesday: "Tuesday",
    wednesday: "Wednesday",
    thursday: "Thursday",
    friday: "Friday",
    saturday: "Saturday",
    sunday: "Sunday",
};

export interface SubjectDaySlot {
    subject: string;
    from: string;
    to: string;
}

export type SubjectScheduleValue = Record<string, SubjectDaySlot[]>; // day -> slots

interface SubjectScheduleGridProps {
    subjects: string[];
    value: SubjectScheduleValue;
    onChange: (value: SubjectScheduleValue) => void;
}

/**
 * Weekly schedule builder for a bundle's per-subject sessions — every day of the
 * week is shown up front, and each session row on a day picks which of the
 * bundle's subjects it's for plus a start/end time, rather than asking for an
 * abstract "sessions per week" count per subject. This is a suggested template:
 * admin can still adjust the actual per-batch schedule at approval time.
 */
export function SubjectScheduleGrid({ subjects, value, onChange }: SubjectScheduleGridProps) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const addSlot = (day: string) => {
        const slots = value[day] || [];
        onChange({
            ...value,
            [day]: [...slots, { subject: subjects[0] || "", from: "09:00", to: "10:00" }],
        });
    };

    const updateSlot = (day: string, index: number, patch: Partial<SubjectDaySlot>) => {
        const slots = [...(value[day] || [])];
        slots[index] = { ...slots[index], ...patch };
        onChange({ ...value, [day]: slots });
    };

    const removeSlot = (day: string, index: number) => {
        const slots = [...(value[day] || [])];
        slots.splice(index, 1);
        onChange({ ...value, [day]: slots });
    };

    const subjectOptions = subjects.map((s) => ({ value: s, label: s }));

    return (
        <Box style={{ borderRadius: radii.md, overflow: "hidden", border: `1px solid ${c.border}` }}>
            {DAYS.map((day, i) => {
                const slots = value[day] || [];
                return (
                    <Box
                        key={day}
                        py={12}
                        px={12}
                        style={{
                            borderBottom: i === DAYS.length - 1 ? "none" : `1px solid ${c.border}`,
                            backgroundColor: slots.length > 0 ? c.surface : c.surfaceCard,
                        }}
                    >
                        <Group justify="space-between" align="flex-start" wrap="nowrap">
                            <Text size="sm" fw={slots.length > 0 ? 600 : 400} c={slots.length > 0 ? c.primary : c.textMuted} style={{ minWidth: 100, paddingTop: 6 }}>
                                {DAY_LABELS[day]}
                            </Text>

                            <Stack gap="xs" align="flex-end" style={{ flexGrow: 1 }}>
                                {slots.map((slot, idx) => (
                                    <Group gap={6} key={idx} wrap="wrap">
                                        <Select
                                            size="sm"
                                            placeholder="Subject"
                                            data={subjectOptions}
                                            value={slot.subject}
                                            onChange={(v) => updateSlot(day, idx, { subject: v || "" })}
                                            w={160}
                                        />
                                        <TimeInput
                                            size="sm"
                                            value={slot.from}
                                            onChange={(e) => updateSlot(day, idx, { from: e.currentTarget.value })}
                                            w={110}
                                        />
                                        <Text size="xs" c="dimmed">to</Text>
                                        <TimeInput
                                            size="sm"
                                            value={slot.to}
                                            onChange={(e) => updateSlot(day, idx, { to: e.currentTarget.value })}
                                            w={110}
                                        />
                                        <ActionIcon variant="light" color="red" size="md" onClick={() => removeSlot(day, idx)}>
                                            <IconTrash size={16} />
                                        </ActionIcon>
                                    </Group>
                                ))}
                                <Button
                                    size="xs"
                                    variant="light"
                                    color="ocean"
                                    leftSection={<IconPlus size={14} />}
                                    onClick={() => addSlot(day)}
                                    disabled={subjects.length === 0}
                                >
                                    Add session
                                </Button>
                            </Stack>
                        </Group>
                    </Box>
                );
            })}
        </Box>
    );
}
