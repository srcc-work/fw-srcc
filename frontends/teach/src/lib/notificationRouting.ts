// Single source of truth for "click a notification, land on the right page" -
// used by both TeachTopNav's dropdown and the full /notifications page, so
// the two can never drift out of sync on routing rules (they previously did -
// TeachTopNav had far fewer branches wired than this page did). Keep in sync
// with the `createNotification`/`createBulkNotifications` call sites in
// services/scheduling-service and services/exam-service that target teachers.

const SYSTEM_ROUTE_BY_TYPE: Record<string, (n: any) => string> = {
    NEW_DOUBT: (n) => `/doubts${n.metadata?.doubtId ? `?highlight=${n.metadata.doubtId}` : ""}`,
    COURSE_REVIEWED: (n) => `/courses${n.metadata?.courseId ? `?highlight=${n.metadata.courseId}` : ""}`,
    PAYSLIP_FINALIZED: (n) => `/earnings${n.metadata?.payslipId ? `?highlight=${n.metadata.payslipId}` : ""}`,
    PAYSLIP_PAID: (n) => `/earnings${n.metadata?.payslipId ? `?highlight=${n.metadata.payslipId}` : ""}`,
    TEACHER_PAYMENT_AVAILABLE: (n) => `/earnings${n.metadata?.teacherPaymentId ? `?highlight=${n.metadata.teacherPaymentId}` : ""}`,
    TEACHER_PAYMENT_REJECTED: (n) => `/earnings${n.metadata?.teacherPaymentId ? `?highlight=${n.metadata.teacherPaymentId}` : ""}`,
    TEACHER_PAYMENT_PAID: (n) => `/earnings${n.metadata?.teacherPaymentId ? `?highlight=${n.metadata.teacherPaymentId}` : ""}`,
};

export function getNotificationRoute(n: any): string | null {
    if (typeof n.metadata?.url === "string" && /^\/(?!\/)/.test(n.metadata.url)) return n.metadata.url;
    if (n.category === "CHAT" && n.metadata?.conversationId) return `/chat?convId=${n.metadata.conversationId}`;
    if (n.category === "CLASS" || n.category === "SCHEDULE") {
        const id = n.metadata?.classId || n.metadata?.batchId;
        return id ? `/schedule?highlight=${id}` : `/schedule`;
    }
    if (n.category === "EXAM") return n.metadata?.examId ? `/exercises?highlight=${n.metadata.examId}` : `/exercises`;
    if (n.category === "ENROLLMENT") return n.metadata?.batchId ? `/batches?highlight=${n.metadata.batchId}` : `/batches`;
    if (n.category === "SYSTEM") {
        const route = SYSTEM_ROUTE_BY_TYPE[n.type];
        return route ? route(n) : null;
    }
    if (n.category === "BROADCAST" && n.metadata?.url) return n.metadata.url;
    return null;
}
