// Single source of truth for "click a notification, land on the right page" -
// used by both AdminTopNav's dropdown and the full /notifications page, so
// the two can never drift out of sync on routing rules (they previously did).
// Keep in sync with the `createNotification`/`createBulkNotifications` call
// sites in services/scheduling-service, services/auth-service, services/exam-service.

const ENROLLMENT_ROUTE_BY_TYPE: Record<string, (n: any) => string> = {
    REGISTRATION_PENDING: (n) => `/enrollment?tab=registrations${n.metadata?.registrationId ? `&highlight=${n.metadata.registrationId}` : ""}`,
    COUNSELLING_BOOKED: (n) => `/enrollment?tab=counselling${n.metadata?.bookingId ? `&highlight=${n.metadata.bookingId}` : ""}`,
};

const SYSTEM_ROUTE_BY_TYPE: Record<string, (n: any) => string> = {
    NEW_TEACHER_APPLICATION: (n) => `/career-applications${n.metadata?.applicationId ? `?highlight=${n.metadata.applicationId}` : ""}`,
    TEACHER_PAYMENT_REQUESTED: (n) => `/payroll${n.metadata?.teacherPaymentId ? `?highlight=${n.metadata.teacherPaymentId}` : ""}`,
    COURSE_SUBMITTED: (n) => `/courses${n.metadata?.courseId ? `?highlight=${n.metadata.courseId}` : ""}`,
    BOOK_REQUEST: () => `/library`,
    TEACHER_NO_SHOW: (n) => `/schedule${n.metadata?.classId ? `?highlight=${n.metadata.classId}` : ""}`,
    TEACHER_MODERATION_ACTION: () => `/audit-logs`,
    AUDIT_LOG: () => `/audit-logs`,
};

export function getNotificationRoute(n: any): string | null {
    if (typeof n.metadata?.url === "string" && /^\/(?!\/)/.test(n.metadata.url)) return n.metadata.url;
    if (n.category === "CHAT" && n.metadata?.conversationId) return `/chat?convId=${n.metadata.conversationId}`;
    if (n.category === "EXAM") return n.metadata?.examId ? `/exercises?highlight=${n.metadata.examId}` : `/exercises`;
    if (n.category === "ENROLLMENT") {
        const route = ENROLLMENT_ROUTE_BY_TYPE[n.type];
        return route ? route(n) : `/enrollment`;
    }
    if (n.category === "BATCH") {
        return n.metadata?.requestId
            ? `/batches?highlight=${n.metadata.requestId}&tab=change-requests`
            : `/batches?tab=change-requests`;
    }
    if (n.category === "SYSTEM") {
        const route = SYSTEM_ROUTE_BY_TYPE[n.type];
        return route ? route(n) : `/audit-logs`;
    }
    if (n.category === "BROADCAST" && n.metadata?.url) return n.metadata.url;
    return null;
}
