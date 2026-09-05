// Fixed, small, well-known taxonomy — unlike subjects/grades this doesn't need
// to be admin-editable, so it's a plain constant rather than an option table.
// Must stay in sync with the identical copy in frontends/learn.
export interface SupportCategoryDef {
    subcategories: string[];
    needsClass?: boolean;
    needsBatch?: boolean;
}

export const SUPPORT_TAXONOMY: Record<string, SupportCategoryDef> = {
    "Class Issue": {
        subcategories: [
            "No-show (teacher/student didn't join)",
            "Audio/video problem",
            "Whiteboard not working",
            "Recording missing or broken",
            "Wrong schedule/timing",
            "Other class issue",
        ],
        needsClass: true,
    },
    "Batch & Enrollment": {
        subcategories: [
            "Wrong batch assigned",
            "Want to switch batch",
            "Batch schedule conflict",
            "Other enrollment issue",
        ],
        needsBatch: true,
    },
    "Exercises & Exams": {
        subcategories: [
            "Exam not loading",
            "Score/grading issue",
            "Submission problem",
            "Other exercise issue",
        ],
        needsClass: true,
    },
    "Payment & Billing": {
        subcategories: [
            "Payment failed",
            "Refund request",
            "Invoice/receipt issue",
            "Discount/promo not applied",
            "Other billing issue",
        ],
    },
    "Account & Access": {
        subcategories: [
            "Can't log in",
            "Wrong role/portal",
            "Profile info incorrect",
            "Change email/phone",
            "Other account issue",
        ],
    },
    Technical: {
        subcategories: [
            "App crashing/bug",
            "Slow performance",
            "Notification issue",
            "Other technical issue",
        ],
    },
    Other: {
        subcategories: ["General feedback", "Feature request", "Other"],
    },
};

export const SUPPORT_CATEGORY_OPTIONS = Object.keys(SUPPORT_TAXONOMY);

export const PRIORITY_OPTIONS = [
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
    { value: "urgent", label: "Urgent" },
];

export const STATUS_META: Record<string, { label: string; color: string }> = {
    open: { label: "Open", color: "blue" },
    in_progress: { label: "In Progress", color: "orange" },
    resolved: { label: "Resolved", color: "teal" },
    closed: { label: "Closed", color: "gray" },
};

export const PRIORITY_META: Record<string, { label: string; color: string }> = {
    low: { label: "Low", color: "gray" },
    medium: { label: "Medium", color: "blue" },
    high: { label: "High", color: "orange" },
    urgent: { label: "Urgent", color: "red" },
};
