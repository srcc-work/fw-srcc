"use client";
import React from "react";
import {
    Box,
    Switch,
    Text,
    Group,
    Collapse,
    ActionIcon,
    Stack,
    Button,
} from "@mantine/core";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { colors } from "@/theme/tokens";
import { useMantineColorScheme } from "@mantine/core";

export interface TimeSlot {
    from: string;
    to: string;
    batchSize?: number;
}

export interface AvailabilityValue {
    enabled: boolean;
    slots?: TimeSlot[];
    // Legacy fields
    from?: string;
    to?: string;
}

export interface AvailabilityGridProps {
    value: Record<string, AvailabilityValue>;
    onChange: (value: Record<string, AvailabilityValue>) => void;
    readOnly?: boolean;
    showBatchSize?: boolean;
    fixed1HourGap?: boolean;
    assignedSlots?: { day: string; index: number }[];
}

const DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
] as const;

export const DEFAULT_AVAILABILITY: Record<string, AvailabilityValue> = {
    Monday: { enabled: false, slots: [{ from: "09:00", to: "11:00" }] },
    Tuesday: { enabled: false, slots: [{ from: "09:00", to: "11:00" }] },
    Wednesday: { enabled: false, slots: [{ from: "09:00", to: "11:00" }] },
    Thursday: { enabled: false, slots: [{ from: "09:00", to: "11:00" }] },
    Friday: { enabled: false, slots: [{ from: "09:00", to: "11:00" }] },
    Saturday: { enabled: false, slots: [{ from: "10:00", to: "12:00" }] },
    Sunday: { enabled: false, slots: [{ from: "10:00", to: "12:00" }] },
};

export function AvailabilityGrid({
    value,
    onChange,
    readOnly = false,
    showBatchSize = false,
    fixed1HourGap = false,
    assignedSlots = [],
}: AvailabilityGridProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;

    const getSlots = (row: AvailabilityValue): TimeSlot[] => {
        if (row.slots && row.slots.length > 0) return row.slots;
        if (row.from && row.to) return [{ from: row.from, to: row.to }];
        return [{ from: "09:00", to: "17:00" }];
    };

    const handleToggle = (day: string, enabled: boolean) => {
        const row = value[day] || { enabled: false };
        const slots = getSlots(row);
        onChange({ ...value, [day]: { ...row, enabled, slots } });
    };

    const handleTime = (
        day: string,
        index: number,
        field: keyof TimeSlot,
        v: string,
    ) => {
        const row = value[day] || { enabled: false };
        const slots = [...getSlots(row)];

        if (field === "from" && fixed1HourGap) {
            const [h, m] = v.split(":").map(Number);
            if (!isNaN(h) && !isNaN(m)) {
                const toH = (h + 1).toString().padStart(2, "0");
                const toM = m.toString().padStart(2, "0");
                slots[index] = {
                    ...slots[index],
                    from: v,
                    to: `${toH}:${toM}`,
                };
            } else {
                slots[index] = { ...slots[index], from: v };
            }
        } else {
            slots[index] = {
                ...slots[index],
                [field]: field === "batchSize" ? Number(v) : v,
            };
        }

        onChange({ ...value, [day]: { ...row, slots } });
    };

    const addSlot = (day: string) => {
        const row = value[day] || { enabled: false };
        const slots = [
            ...getSlots(row),
            { from: "17:00", to: "18:00", batchSize: 15 },
        ];
        onChange({ ...value, [day]: { ...row, slots } });
    };

    const removeSlot = (day: string, index: number) => {
        const row = value[day] || { enabled: false };
        const slots = [...getSlots(row)];
        slots.splice(index, 1);
        onChange({ ...value, [day]: { ...row, slots } });
    };

    return (
        <Box
            style={{
                borderRadius: 12,
                overflow: "hidden",
                border: `1px solid ${tColors.border}`,
            }}
        >
            {DAYS.map((day, i) => {
                const row = value[day] || { enabled: false };
                const slots = getSlots(row);
                const isLast = i === DAYS.length - 1;

                return (
                    <Box
                        key={day}
                        py={12}
                        px={12}
                        style={{
                            borderBottom: isLast
                                ? "none"
                                : `1px solid ${tColors.border}`,
                            backgroundColor: row.enabled
                                ? tColors.surface
                                : tColors.surfaceCard,
                            transition: "background-color 0.15s ease",
                        }}
                    >
                        <Group
                            justify="space-between"
                            align="flex-start"
                            wrap="nowrap"
                        >
                            <Group
                                gap="md"
                                wrap="nowrap"
                                style={{ minWidth: 140, paddingTop: 6 }}
                            >
                                {!readOnly && (
                                    <Switch
                                        size="sm"
                                        checked={row.enabled}
                                        onChange={(e) =>
                                            handleToggle(
                                                day,
                                                e.currentTarget.checked,
                                            )
                                        }
                                        color="ocean.6"
                                    />
                                )}
                                <Text
                                    size="sm"
                                    fw={row.enabled ? 600 : 400}
                                    c={
                                        row.enabled
                                            ? colors.primary
                                            : colors.textMuted
                                    }
                                >
                                    {day}
                                </Text>
                            </Group>

                            {readOnly ? (
                                row.enabled ? (
                                    <Stack gap="xs" align="flex-end">
                                        {slots.map((slot, idx) => (
                                            <Group gap={6} key={idx}>
                                                <Text
                                                    size="xs"
                                                    fw={500}
                                                    style={{
                                                        padding: "3px 8px",
                                                        borderRadius: 6,
                                                        background:
                                                            tColors.surfaceCard,
                                                        border: `1px solid ${tColors.border}`,
                                                        color: tColors.textPrimary,
                                                    }}
                                                >
                                                    {slot.from}
                                                </Text>
                                                <Text size="xs" c="dimmed">
                                                    to
                                                </Text>
                                                <Text
                                                    size="xs"
                                                    fw={500}
                                                    style={{
                                                        padding: "3px 8px",
                                                        borderRadius: 6,
                                                        background:
                                                            tColors.surfaceCard,
                                                        border: `1px solid ${tColors.border}`,
                                                        color: tColors.textPrimary,
                                                    }}
                                                >
                                                    {slot.to}
                                                </Text>
                                                {showBatchSize &&
                                                    slot.batchSize && (
                                                        <Text
                                                            size="xs"
                                                            c="dimmed"
                                                        >
                                                            ({slot.batchSize}{" "}
                                                            students)
                                                        </Text>
                                                    )}
                                            </Group>
                                        ))}
                                    </Stack>
                                ) : (
                                    <Text
                                        size="xs"
                                        fs="italic"
                                        c="dimmed"
                                        mt={6}
                                    >
                                        Not available
                                    </Text>
                                )
                            ) : row.enabled ? (
                                <Stack
                                    gap="xs"
                                    align="flex-end"
                                    style={{ flexGrow: 1 }}
                                >
                                    {slots.map((slot, idx) => {
                                        const isAssigned = assignedSlots.some(
                                            (a) =>
                                                a.day === day &&
                                                a.index === idx,
                                        );
                                        return (
                                            <Group gap={6} key={idx}>
                                                <input
                                                    type="time"
                                                    value={slot.from}
                                                    disabled={
                                                        isAssigned || readOnly
                                                    }
                                                    onChange={(e) =>
                                                        handleTime(
                                                            day,
                                                            idx,
                                                            "from",
                                                            e.target.value,
                                                        )
                                                    }
                                                    style={{
                                                        padding: "8px 12px",
                                                        borderRadius: 8,
                                                        border: `1px solid ${tColors.border}`,
                                                        fontSize: 16,
                                                        backgroundColor:
                                                            tColors.surfaceCard,
                                                        color: tColors.textPrimary,
                                                    }}
                                                />
                                                <Text size="xs" c="dimmed">
                                                    to
                                                </Text>
                                                <input
                                                    type="time"
                                                    value={slot.to}
                                                    disabled={
                                                        isAssigned ||
                                                        fixed1HourGap ||
                                                        readOnly
                                                    }
                                                    onChange={(e) =>
                                                        handleTime(
                                                            day,
                                                            idx,
                                                            "to",
                                                            e.target.value,
                                                        )
                                                    }
                                                    style={{
                                                        padding: "8px 12px",
                                                        borderRadius: 8,
                                                        border: `1px solid ${tColors.border}`,
                                                        fontSize: 16,
                                                        backgroundColor:
                                                            fixed1HourGap
                                                                ? tColors.surface
                                                                : tColors.surfaceCard,
                                                        color: fixed1HourGap
                                                            ? tColors.textMuted
                                                            : tColors.textPrimary,
                                                    }}
                                                />
                                                {showBatchSize && (
                                                    <input
                                                        type="number"
                                                        placeholder="Max"
                                                        title="Batch Size"
                                                        value={
                                                            slot.batchSize || ""
                                                        }
                                                        onChange={(e) =>
                                                            handleTime(
                                                                day,
                                                                idx,
                                                                "batchSize",
                                                                e.target.value,
                                                            )
                                                        }
                                                        style={{
                                                            width: 50,
                                                            padding: "4px 8px",
                                                            borderRadius: 6,
                                                            border: `1px solid ${tColors.border}`,
                                                            fontSize: 13,
                                                            backgroundColor:
                                                                tColors.surfaceCard,
                                                            color: tColors.textPrimary,
                                                        }}
                                                    />
                                                )}
                                                {slots.length > 1 && (
                                                    <ActionIcon
                                                        variant="subtle"
                                                        color="red"
                                                        size="sm"
                                                        onClick={() =>
                                                            removeSlot(day, idx)
                                                        }
                                                        disabled={readOnly}
                                                    >
                                                        <IconTrash size={14} />
                                                    </ActionIcon>
                                                )}
                                            </Group>
                                        );
                                    })}
                                    <Button
                                        size="compact-xs"
                                        variant="subtle"
                                        color="ocean"
                                        leftSection={<IconPlus size={12} />}
                                        onClick={() => addSlot(day)}
                                    >
                                        Add Slot
                                    </Button>
                                </Stack>
                            ) : null}
                        </Group>
                    </Box>
                );
            })}
        </Box>
    );
}
