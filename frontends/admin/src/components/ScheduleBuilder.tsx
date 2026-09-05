import React from "react";
import { IconClock, IconPlus, IconX } from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
const Clock = (p: any) => <IconClock {...p} />;
const Plus = (p: any) => <IconPlus {...p} />;
const X = (p: any) => <IconX {...p} />;

export type ScheduleSlot = {
    start: string;
    end: string;
};

export type ScheduleDay = {
    enabled: boolean;
    slots: ScheduleSlot[];
};

export type WeeklySchedule = {
    monday: ScheduleDay;
    tuesday: ScheduleDay;
    wednesday: ScheduleDay;
    thursday: ScheduleDay;
    friday: ScheduleDay;
    saturday: ScheduleDay;
    sunday: ScheduleDay;
};

const defaultSlot = { start: "10:00", end: "11:00" };
const defaultDay = { enabled: false, slots: [{ ...defaultSlot }] };

export const defaultSchedule: WeeklySchedule = {
    monday: { ...defaultDay, slots: [{ ...defaultSlot }] },
    tuesday: { ...defaultDay, slots: [{ ...defaultSlot }] },
    wednesday: { ...defaultDay, slots: [{ ...defaultSlot }] },
    thursday: { ...defaultDay, slots: [{ ...defaultSlot }] },
    friday: { ...defaultDay, slots: [{ ...defaultSlot }] },
    saturday: { ...defaultDay, slots: [{ ...defaultSlot }] },
    sunday: { ...defaultDay, slots: [{ ...defaultSlot }] },
};

export default function ScheduleBuilder({
    value,
    onChange,
}: {
    value: WeeklySchedule;
    onChange: (val: WeeklySchedule) => void;
}) {
    const days = [
        { key: "monday", label: "Monday" },
        { key: "tuesday", label: "Tuesday" },
        { key: "wednesday", label: "Wednesday" },
        { key: "thursday", label: "Thursday" },
        { key: "friday", label: "Friday" },
        { key: "saturday", label: "Saturday" },
        { key: "sunday", label: "Sunday" },
    ];

    const toggleDay = (key: keyof WeeklySchedule) => {
        onChange({
            ...value,
            [key]: { ...value[key], enabled: !value[key].enabled },
        });
    };

    const updateTime = (
        key: keyof WeeklySchedule,
        index: number,
        field: "start" | "end",
        val: string,
    ) => {
        const newSlots = [...value[key].slots];
        newSlots[index] = { ...newSlots[index], [field]: val };
        onChange({
            ...value,
            [key]: { ...value[key], slots: newSlots },
        });
    };

    const addSlot = (key: keyof WeeklySchedule) => {
        const newSlots = [...value[key].slots, { ...defaultSlot }];
        onChange({
            ...value,
            [key]: { ...value[key], slots: newSlots },
        });
    };

    const removeSlot = (key: keyof WeeklySchedule, index: number) => {
        const newSlots = value[key].slots.filter((_, i) => i !== index);
        if (newSlots.length === 0) {
            onChange({
                ...value,
                [key]: {
                    ...value[key],
                    enabled: false,
                    slots: [{ ...defaultSlot }],
                },
            });
        } else {
            onChange({
                ...value,
                [key]: { ...value[key], slots: newSlots },
            });
        }
    };

    return (
        <div className="space-y-3">
            {days.map((day) => {
                const d = value[day.key as keyof WeeklySchedule] || defaultDay;
                // ensure slots array exists for older formatted states
                const slots = Array.isArray(d.slots)
                    ? d.slots
                    : [
                          {
                              start: (d as any).start || "10:00",
                              end: (d as any).end || "11:00",
                          },
                      ];

                return (
                    <div
                        key={day.key}
                        className={`flex flex-col gap-3 p-3 rounded-xl border transition-colors ${d.enabled ? "border-blue-200 bg-blue-50/50 dark:border-blue-900/50 dark:bg-blue-900/10" : "border-[var(--border)] bg-[var(--surface)]"}`}
                    >
                        <div className="flex items-start">
                            <div
                                className="flex items-center gap-3 w-32 shrink-0 cursor-pointer pt-2"
                                onClick={() =>
                                    toggleDay(day.key as keyof WeeklySchedule)
                                }
                            >
                                <div
                                    className={`w-10 h-6 rounded-full flex items-center p-1 transition-colors ${d.enabled ? "bg-blue-600" : "bg-slate-300"}`}
                                >
                                    <div
                                        className={`bg-[var(--surface-card)] w-4 h-4 rounded-full shadow-sm transition-transform ${d.enabled ? "translate-x-4" : "translate-x-0"}`}
                                    />
                                </div>
                                <span
                                    className={`text-sm font-medium ${d.enabled ? "text-[var(--text-primary)] " : "text-[var(--text-muted)]"}`}
                                >
                                    {day.label}
                                </span>
                            </div>

                            <div
                                className={`flex flex-col gap-2 flex-1 transition-opacity ${d.enabled ? "opacity-100" : "opacity-30 pointer-events-none"}`}
                            >
                                <AnimatePresence>
                                    {slots.map((slot, index) => (
                                        <motion.div
                                            key={index}
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{
                                                opacity: 1,
                                                height: "auto",
                                            }}
                                            exit={{ opacity: 0, height: 0 }}
                                            className="flex items-center gap-2 overflow-hidden"
                                        >
                                            <div className="relative flex-1">
                                                <Clock
                                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                                                    size={16}
                                                />
                                                <input
                                                    type="time"
                                                    value={slot.start}
                                                    onChange={(e) =>
                                                        updateTime(
                                                            day.key as keyof WeeklySchedule,
                                                            index,
                                                            "start",
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="w-full pl-10 pr-3 h-10 text-sm rounded-lg border border-[var(--border)] bg-[var(--surface-card)] outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 [&::-webkit-calendar-picker-indicator]:hidden"
                                                />
                                            </div>
                                            <span className="text-[var(--text-muted)] text-sm">
                                                to
                                            </span>
                                            <div className="relative flex-1">
                                                <Clock
                                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                                                    size={16}
                                                />
                                                <input
                                                    type="time"
                                                    value={slot.end}
                                                    onChange={(e) =>
                                                        updateTime(
                                                            day.key as keyof WeeklySchedule,
                                                            index,
                                                            "end",
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="w-full pl-10 pr-3 h-10 text-sm rounded-lg border border-[var(--border)] bg-[var(--surface-card)] outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 [&::-webkit-calendar-picker-indicator]:hidden"
                                                />
                                            </div>
                                            {slots.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        removeSlot(
                                                            day.key as keyof WeeklySchedule,
                                                            index,
                                                        )
                                                    }
                                                    className="p-2 text-red-500 hover:bg-[var(--danger)]\/10 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                                                >
                                                    <X size={16} />
                                                </button>
                                            )}
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>
                        </div>

                        {d.enabled && (
                            <div className="flex justify-end pl-32">
                                <button
                                    type="button"
                                    onClick={() =>
                                        addSlot(day.key as keyof WeeklySchedule)
                                    }
                                    className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 flex items-center gap-1 bg-[var(--surface-card)] px-3 py-1.5 rounded-lg border border-[var(--border)] shadow-sm transition-colors"
                                >
                                    <Plus size={14} /> Add another slot
                                </button>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
