"use client";
import React from "react";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Switch } from "@/components/ui/FormFields";
import { Button } from "@/components/ui/Button";
import { Plus, Trash1 } from "@tailgrids/icons";
import { colors } from "@/theme/tokens";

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
    originalValue?: Record<string, AvailabilityValue>;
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
    originalValue,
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
        slots[index] = {
            ...slots[index],
            [field]: field === "batchSize" ? Number(v) : v,
        };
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
        <div style={{ borderRadius: 12, overflow: "hidden", border: `1px solid ${tColors.border}` }}>
            {DAYS.map((day, i) => {
                const row = value[day] || { enabled: false };
                const slots = getSlots(row);
                const isLast = i === DAYS.length - 1;

                return (
                    <div
                        key={day}
                        style={{
                            padding: "12px",
                            borderBottom: isLast ? "none" : `1px solid ${tColors.border}`,
                            backgroundColor: row.enabled ? tColors.surface : tColors.surfaceCard,
                            transition: "background-color 0.15s ease",
                        }}
                    >
                        <div className="flex items-start justify-between flex-nowrap gap-3">
                            <div className="flex items-center gap-4 flex-nowrap" style={{ minWidth: 140, paddingTop: 6 }}>
                                {!readOnly && (
                                    <Switch
                                        checked={row.enabled}
                                        onChange={(checked) => handleToggle(day, checked)}
                                        disabled={!!(originalValue && originalValue[day]?.enabled)}
                                    />
                                )}
                                <p
                                    className="text-sm"
                                    style={{
                                        fontWeight: row.enabled ? 600 : 400,
                                        color: row.enabled ? tColors.primary : tColors.textMuted,
                                    }}
                                >
                                    {day}
                                </p>
                            </div>

                            {readOnly ? (
                                row.enabled ? (
                                    <div className="flex flex-col items-end gap-1.5">
                                        {slots.map((slot, idx) => (
                                            <div className="flex items-center gap-1.5" key={idx}>
                                                <span
                                                    className="text-xs font-medium"
                                                    style={{
                                                        padding: "3px 8px",
                                                        borderRadius: 6,
                                                        background: tColors.surfaceCard,
                                                        border: `1px solid ${tColors.border}`,
                                                        color: tColors.textPrimary,
                                                    }}
                                                >
                                                    {slot.from}
                                                </span>
                                                <span className="text-xs text-slate-500">to</span>
                                                <span
                                                    className="text-xs font-medium"
                                                    style={{
                                                        padding: "3px 8px",
                                                        borderRadius: 6,
                                                        background: tColors.surfaceCard,
                                                        border: `1px solid ${tColors.border}`,
                                                        color: tColors.textPrimary,
                                                    }}
                                                >
                                                    {slot.to}
                                                </span>
                                                {showBatchSize && slot.batchSize && (
                                                    <span className="text-xs text-slate-500">
                                                        ({slot.batchSize} students)
                                                    </span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs italic text-slate-500 mt-1.5">
                                        Not available
                                    </p>
                                )
                            ) : (
                                row.enabled && (
                                    <div className="flex flex-col items-end gap-1.5 flex-grow">
                                        {slots.map((slot, idx) => {
                                            const isLocked =
                                                originalValue &&
                                                originalValue[day]?.enabled &&
                                                idx <
                                                    (originalValue[day]?.slots
                                                        ?.length ||
                                                        (originalValue[day]?.from ? 1 : 0));
                                            return (
                                                <div className="flex items-center gap-1.5" key={idx}>
                                                    <input
                                                        type="time"
                                                        value={slot.from}
                                                        onChange={(e) => handleTime(day, idx, "from", e.target.value)}
                                                        disabled={isLocked}
                                                        style={{
                                                            padding: "8px 12px",
                                                            borderRadius: 8,
                                                            border: `1px solid ${tColors.border}`,
                                                            fontSize: 16,
                                                            backgroundColor: isLocked ? tColors.surface : tColors.surfaceCard,
                                                            color: isLocked ? tColors.textMuted : tColors.textPrimary,
                                                        }}
                                                    />
                                                    <span className="text-xs text-slate-500">to</span>
                                                    <input
                                                        type="time"
                                                        value={slot.to}
                                                        onChange={(e) => handleTime(day, idx, "to", e.target.value)}
                                                        disabled={isLocked}
                                                        style={{
                                                            padding: "8px 12px",
                                                            borderRadius: 8,
                                                            border: `1px solid ${tColors.border}`,
                                                            fontSize: 16,
                                                            backgroundColor: isLocked ? tColors.surface : tColors.surfaceCard,
                                                            color: isLocked ? tColors.textMuted : tColors.textPrimary,
                                                        }}
                                                    />
                                                    {showBatchSize && (
                                                        <input
                                                            type="number"
                                                            placeholder="Max"
                                                            title="Batch Size"
                                                            value={slot.batchSize || ""}
                                                            onChange={(e) => handleTime(day, idx, "batchSize", e.target.value)}
                                                            disabled={isLocked}
                                                            style={{
                                                                width: 70,
                                                                padding: "8px 12px",
                                                                borderRadius: 8,
                                                                border: `1px solid ${tColors.border}`,
                                                                fontSize: 16,
                                                                backgroundColor: isLocked ? tColors.surface : tColors.surfaceCard,
                                                                color: isLocked ? tColors.textMuted : tColors.textPrimary,
                                                            }}
                                                        />
                                                    )}
                                                    {slots.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => removeSlot(day, idx)}
                                                            disabled={isLocked}
                                                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                                                            style={{ backgroundColor: `${colors.danger}1A`, color: colors.danger }}
                                                        >
                                                            <Trash1 size={18} />
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            leftSection={<Plus size={16} />}
                                            onClick={() => addSlot(day)}
                                        >
                                            Add Slot
                                        </Button>
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
