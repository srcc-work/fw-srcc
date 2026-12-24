// Single source of truth for "click a notification, land on the right page" -
// used by both GlobalNavbar's dropdown and the full /notifications page, so
// the two can never drift out of sync on routing rules (they previously did -
// GlobalNavbar silently no-op'd on most SYSTEM-category types that this page
// already handled, e.g. certificates/fees/library/referral never navigated
// anywhere when clicked). Keep in sync with the `createNotification`/
// `createBulkNotifications` call sites in services/scheduling-service and
// services/exam-service that target students.

const SYSTEM_ROUTE_BY_TYPE: Record<string, (n: any) => string> = {
    CERTIFICATE_ISSUED: (n) => `/certificates${n.metadata?.certificateId ? `?highlight=${n.metadata.certificateId}` : ""}`,
    BATCH_CHANGE_DECIDED: () => `/batches?tab=change-request`,
    PAYMENT_CONFIRMED: (n) => `/fees${n.metadata?.paymentId ? `?highlight=${n.metadata.paymentId}` : ""}`,
    PAYMENT_REMINDER: (n) => `/fees${n.metadata?.paymentId ? `?highlight=${n.metadata.paymentId}` : ""}`,
    REFERRAL_UPDATED: () => `/referral`,
    BOOK_ISSUED: () => `/library`,
    BOOK_REQUEST_REJECTED: () => `/library`,
};

export function getNotificationRoute(n: any): string | null {
    if (typeof n.metadata?.url === "string" && /^\/(?!\/)/.test(n.metadata.url)) return n.metadata.url;
    if (n.metadata?.action === "OPEN_NOTES" && n.metadata?.classId) return `/schedule?notesOpen=${n.metadata.classId}`;
    if (n.category === "CHAT" && n.metadata?.conversationId) return `/chat?convId=${n.metadata.conversationId}`;
    if (n.category === "CLASS") {
        if ((n.type === "NEW_HOMEWORK" || n.type === "HOMEWORK_GRADED") && n.metadata?.homeworkId) {
            return `/assignments?highlight=${n.metadata.homeworkId}`;
        }
        return n.metadata?.classId ? `/schedule?highlight=${n.metadata.classId}` : `/schedule`;
    }
    if (n.category === "SCHEDULE") return n.metadata?.classId ? `/schedule?highlight=${n.metadata.classId}` : `/schedule`;
    if (n.category === "EXAM") return n.metadata?.examId ? `/exercises?highlight=${n.metadata.examId}` : `/exercises`;
    if (n.category === "ENROLLMENT") return n.metadata?.batchId ? `/batches?highlight=${n.metadata.batchId}` : `/batches`;
    if (n.category === "BATCH") return `/batches?tab=change-request`;
    if (n.category === "SYSTEM") {
        if (n.metadata?.doubtId) return `/doubts?highlight=${n.metadata.doubtId}`;
        const route = SYSTEM_ROUTE_BY_TYPE[n.type];
        return route ? route(n) : `/schedule`;
    }
    if (n.category === "BROADCAST" && n.metadata?.url) return n.metadata.url;
    return null;
}
