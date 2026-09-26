import {
    Bell1 as IconBell,
    Message2Reversed as IconMessageCircle,
    CalendarTime as IconCalendarEvent,
    Pencil1 as IconClipboardList,
    UserMultiple1 as IconUsers,
    Megaphone1 as IconSpeakerphone,
} from "@tailgrids/icons";

// Shared between GlobalNavbar's dropdown and the full /notifications page so
// the two surfaces never drift on how a category is presented. Category is
// conveyed by icon + label only (no per-category hue) so the list stays
// within the navy/orange palette.
export const NOTIF_CATEGORY_META: Record<
    string,
    { icon: React.ComponentType<{ size?: number }>; label: string }
> = {
    CHAT: { icon: IconMessageCircle, label: "Chat" },
    CLASS: { icon: IconCalendarEvent, label: "Class" },
    SCHEDULE: { icon: IconCalendarEvent, label: "Schedule" },
    EXAM: { icon: IconClipboardList, label: "Exercise" },
    ENROLLMENT: { icon: IconUsers, label: "Batch" },
    BATCH: { icon: IconUsers, label: "Batch" },
    BROADCAST: { icon: IconSpeakerphone, label: "Announcement" },
};

export function notifCategoryMeta(category: string) {
    return NOTIF_CATEGORY_META[category] ?? { icon: IconBell, label: "Update" };
}

export function timeAgo(dateStr: string) {
    const then = new Date(dateStr);
    const diffMs = Date.now() - then.getTime();
    const min = Math.floor(diffMs / 60000);
    if (min < 1) return "Now";
    if (min < 60) return `${min} min`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} hr`;
    const day = Math.floor(hr / 24);
    if (day === 1) return "Yesterday";
    if (day < 7) return `${day} days`;
    return then.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
