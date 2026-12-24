"use client";
// Identical in teach, class and admin: change all three.
import type { CalendarDay } from "@/components/ClassCalendar";
import { addDays, isoToday } from "@/lib/format";
import { usePortalData } from "./usePortalApi";

const NONE: CalendarDay[] = [];

/** Holidays and events to draw on the class calendar: three months back, nine ahead. */
export function useCalendarDates(): CalendarDay[] {
    const today = isoToday();
    const { data } = usePortalData<{ events: CalendarDay[] }>(`/calendar-events?from=${addDays(today, -92)}&to=${addDays(today, 275)}&size=100`);
    return data?.events ?? NONE;
}
