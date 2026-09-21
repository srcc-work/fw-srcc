import {
    Bell1 as IconBell,
    Message2Reversed as IconMessageCircle,
    CalendarTime as IconCalendarEvent,
    Pencil1 as IconClipboardList,
    UserMultiple1 as IconUsers,
    Megaphone1 as IconSpeakerphone,
} from "@tailgrids/icons";

// Shared between GlobalNavbar's dropdown and the full /notifications page so
// the two surfaces never drift on how a category is presented.
export const NOTIF_CATEGORY_META: Record<
    string,
    { icon: React.ComponentType<{ size?: number }>; color: string; label: string }
> = {
    CHAT: { icon: IconMessageCircle, color: "grape", label: "Chat" },
    CLASS: { icon: IconCalendarEvent, color: "ocean", label: "Class" },
    SCHEDULE: { icon: IconCalendarEvent, color: "ocean", label: "Schedule" },
    EXAM: { icon: IconClipboardList, color: "orange", label: "Exercise" },
    ENROLLMENT: { icon: IconUsers, color: "teal", label: "Batch" },
    BATCH: { icon: IconUsers, color: "teal", label: "Batch" },
    BROADCAST: { icon: IconSpeakerphone, color: "ocean", label: "Announcement" },
};

export function notifCategoryMeta(category: string) {
    return NOTIF_CATEGORY_META[category] ?? { icon: IconBell, color: "gray", label: "Update" };
}

export function timeAgo(dateStr: string) {
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const min = Math.floor(diffMs / 60000);
    if (min < 1) return "just now";
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d ago`;
    return new Date(dateStr).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });
}
