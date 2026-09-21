import { Bell1, Comment1, FileTextMultiple, UserMultiple1, InfoCircle, Megaphone1, CalendarTime } from "@tailgrids/icons";

// Shared between GlobalNavbar's dropdown and the full /notifications page so
// the two surfaces never drift on how a category is presented.
export const NOTIF_CATEGORY_META: Record<
    string,
    { icon: React.ComponentType<{ size?: number }>; color: string; label: string }
> = {
    CHAT: { icon: Comment1, color: "grape", label: "Chat" },
    CLASS: { icon: CalendarTime, color: "teal", label: "Class" },
    SCHEDULE: { icon: CalendarTime, color: "teal", label: "Schedule" },
    EXAM: { icon: FileTextMultiple, color: "orange", label: "Exercise" },
    ENROLLMENT: { icon: UserMultiple1, color: "teal", label: "Enrollment" },
    BATCH: { icon: UserMultiple1, color: "teal", label: "Batch" },
    SYSTEM: { icon: InfoCircle, color: "ocean", label: "System" },
    BROADCAST: { icon: Megaphone1, color: "ocean", label: "Announcement" },
};

export function notifCategoryMeta(category: string) {
    return NOTIF_CATEGORY_META[category] ?? { icon: Bell1, color: "gray", label: "Update" };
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
