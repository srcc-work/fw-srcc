import type { ClassItem } from "@/modules/teacher/TeacherContext";

export interface BatchLiveState {
    state: "live" | "soon" | "later-today" | "tomorrow" | "scheduled";
    minutesUntil?: number;
}

function isSameDay(a: Date, b: Date) {
    return (
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );
}

// Keep treating a class as potentially live for a short while past its
// scheduled end — real classes routinely run a few minutes over.
const GRACE_MS = 15 * 60 * 1000;

// A timetable row is stuck "ONGOING" forever if the teacher never clicks
// "End class", so status alone can't be trusted — a class has ended once it
// was explicitly ended (endedAt) OR its scheduled window (+grace) has passed.
function hasEnded(c: ClassItem, now: Date): boolean {
    if (c.endedAt) return true;
    if (!c.scheduledFor) return false;
    const start = new Date(c.scheduledFor).getTime();
    if (isNaN(start)) return false;
    const end = start + (Number(c.duration) || 60) * 60000;
    return now.getTime() > end + GRACE_MS;
}

/** Derives a live/upcoming badge state for a batch from its real timetable
 * entries — purely a presentational read of already-fetched class data, no
 * new fetch or write. */
export function deriveBatchLiveState(
    classes: ClassItem[],
    batchId: string,
    now: Date = new Date(),
): BatchLiveState | undefined {
    const relevant = classes.filter(
        (c) =>
            c.batchId === batchId &&
            c.status !== "COMPLETED" &&
            c.status !== "EXPIRED" &&
            !hasEnded(c, now),
    );
    if (relevant.length === 0) return undefined;

    // "Ongoing" only while the class is actually inside its scheduled window —
    // hasEnded() above already bounded the upper end.
    const ongoing = relevant.find(
        (c) =>
            c.status === "ONGOING" &&
            c.scheduledFor &&
            new Date(c.scheduledFor).getTime() <= now.getTime(),
    );
    if (ongoing) return { state: "live" };

    const upcoming = relevant
        .filter((c) => c.scheduledFor && new Date(c.scheduledFor).getTime() > now.getTime())
        .sort(
            (a, b) =>
                new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime(),
        );
    if (upcoming.length === 0) return undefined;

    const next = new Date(upcoming[0].scheduledFor);
    const minutesUntil = Math.round((next.getTime() - now.getTime()) / 60000);

    if (minutesUntil <= 15) return { state: "soon", minutesUntil: Math.max(minutesUntil, 1) };

    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (isSameDay(next, now)) return { state: "later-today" };
    if (isSameDay(next, tomorrow)) return { state: "tomorrow" };
    return { state: "scheduled" };
}
