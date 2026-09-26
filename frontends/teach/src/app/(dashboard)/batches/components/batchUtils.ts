import type { BatchLiveState } from "@/lib/batchLiveState";

export interface BatchStudent {
    id: string;
    name?: string;
    email?: string;
}

export interface TeacherBatch {
    id: string;
    grade: string;
    subject: string;
    name: string;
    description?: string | null;
    cohortId?: string | null;
    sectionName?: string | null;
    isCompleted?: boolean;
    studentCount?: number;
    maxStudents?: number;
    teacherPaymentRate?: number | null;
    availability?: any;
    students?: BatchStudent[];
}

export const WEEK_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** Availability slots per weekday, keyed by the first three letters lowercased. */
export function slotsByDay(availability: any): Record<string, { from: string; to: string }[]> {
    const out: Record<string, { from: string; to: string }[]> = {};
    for (const [day, v] of Object.entries(availability || {}) as [string, any][]) {
        if (!v?.enabled) continue;
        const slots = v.slots || (v.from && v.to ? [v] : []);
        out[day.substring(0, 3).toLowerCase()] = slots.map((s: any) => ({ from: s.from, to: s.to }));
    }
    return out;
}

export interface LiveTag {
    label: string;
    /** Solid pill color; emerald = live, orange = imminent, slate = later. */
    color: string;
}

export function liveTag(batch: TeacherBatch, live?: BatchLiveState): LiveTag | null {
    if (batch.isCompleted || !live) return null;
    if (live.state === "live") return { label: "Ongoing", color: "#059669" };
    if (live.state === "soon") return { label: `Starts in ${live.minutesUntil}m`, color: "#F87B1B" };
    if (live.state === "later-today") return { label: "Later today", color: "#64748B" };
    if (live.state === "tomorrow") return { label: "Tomorrow", color: "#64748B" };
    return null;
}
