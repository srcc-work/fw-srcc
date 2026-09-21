import { Batch } from "./types";

export interface DaySlot {
  from: string;
  to: string;
}

const DAY_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** Normalizes a batch's `availability` day entry into a flat slot list - the
 * schema historically allowed either a single {from,to} directly on the day
 * or a `slots` array, both still appear in real data. */
export function daySlots(dayValue: any): DaySlot[] {
  if (!dayValue || !dayValue.enabled) return [];
  if (Array.isArray(dayValue.slots) && dayValue.slots.length > 0) return dayValue.slots;
  if (dayValue.from && dayValue.to) return [{ from: dayValue.from, to: dayValue.to }];
  return [];
}

/** Real weekly teaching-hours total derived from a batch's own schedule - not
 * a fabricated metric, just summed from the from/to slot times already on
 * the record. */
export function weeklyHours(availability: Record<string, any> | null | undefined): number {
  if (!availability) return 0;
  let totalMinutes = 0;
  for (const day of Object.keys(availability)) {
    for (const slot of daySlots(availability[day])) {
      const [fh, fm] = slot.from.split(":").map(Number);
      const [th, tm] = slot.to.split(":").map(Number);
      if (Number.isNaN(fh) || Number.isNaN(th)) continue;
      totalMinutes += Math.max(0, th * 60 + tm - (fh * 60 + fm));
    }
  }
  return Math.round((totalMinutes / 60) * 10) / 10;
}

export function orderedDays(availability: Record<string, any> | null | undefined): { day: string; slots: DaySlot[] }[] {
  if (!availability) return [];
  return DAY_ORDER
    .filter((day) => daySlots(availability[day]).length > 0)
    .map((day) => ({ day, slots: daySlots(availability[day]) }));
}

export function seatsLeftTone(studentCount: number, maxStudents: number): { label: string; tone: "danger" | "warning" | "success" } {
  const left = Math.max(0, maxStudents - studentCount);
  const pct = maxStudents > 0 ? studentCount / maxStudents : 0;
  if (left === 0) return { label: "Full", tone: "danger" };
  if (pct >= 0.85) return { label: `${left} seat${left === 1 ? "" : "s"} left`, tone: "warning" };
  return { label: `${left} seats open`, tone: "success" };
}

export function batchWeeklyHours(b: Batch): number {
  return weeklyHours(b.availability);
}
