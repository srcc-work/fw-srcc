import type { ReactNode } from "react";
import { Badge as TgBadge, type BadgeProps as TgBadgeProps } from "@/components/tailgrids/core/badge";

export type ChipTone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";

// CLAUDE.md's "no duotone" rule locks this: solid saturated bg + white
// text/dot for every tone, never a light tint + matching-hue text. The
// underlying TailGrid Badge tokens (globals.css) are already overridden to
// solid+white for every color, so this wrapper is a tone->TgBadge color map.
const TONE_TO_TG_COLOR: Record<ChipTone, NonNullable<TgBadgeProps["color"]>> = {
    success: "success",
    warning: "warning",
    danger: "error",
    info: "sky",
    neutral: "gray",
    brand: "primary",
};

// Shared across every payment-status surface (dashboard fee table, Payments
// page, payout ledgers) so the same status always renders the same tone.
export const PAYMENT_STATUS_TONE: Record<string, ChipTone> = {
    paid: "success",
    pending: "warning",
    failed: "danger",
    refunded: "neutral",
};

// Shared across every roll-call surface (teacher attendance desk, admin
// oversight ledger) so PRESENT/LATE/EXCUSED/ABSENT always renders the same tone.
export const ATTENDANCE_STATUS_TONE: Record<string, ChipTone> = {
    PRESENT: "success",
    LATE: "warning",
    EXCUSED: "info",
    ABSENT: "danger",
};

// Shared across the course review queue and course detail views.
export const COURSE_STATUS_TONE: Record<string, ChipTone> = {
    DRAFT: "neutral",
    PENDING_REVIEW: "warning",
    PUBLISHED: "success",
    REJECTED: "danger",
};

export const DOUBT_STATUS_TONE: Record<string, ChipTone> = {
    NEW: "info",
    IN_PROGRESS: "warning",
    ANSWERED: "success",
    RESOLVED: "neutral",
};

export const BOOK_ISSUE_STATUS_TONE: Record<string, ChipTone> = {
    ISSUED: "info",
    OVERDUE: "danger",
    RETURNED: "neutral",
};

export const BOOK_REQUEST_STATUS_TONE: Record<string, ChipTone> = {
    PENDING: "warning",
    APPROVED: "success",
    REJECTED: "danger",
};

export const REFERRAL_STATUS_TONE: Record<string, ChipTone> = {
    PENDING: "warning",
    ENROLLED: "success",
    EXPIRED: "neutral",
};

// Teacher payout status - distinct vocabulary from PAYMENT_STATUS_TONE above
// (that one is student fee payments, this is teacher earnings/payroll).
export const TEACHER_PAYMENT_STATUS_TONE: Record<string, ChipTone> = {
    requested: "info",
    approved: "warning",
    paid: "success",
    rejected: "danger",
    failed: "danger",
};

// Self-serve enrollment funnel status - shared between the registrations
// queue and any place a registration's stage is surfaced.
export const REGISTRATION_STATUS_TONE: Record<string, ChipTone> = {
    REGISTERED: "neutral",
    REG_FEE_PAID: "info",
    PENDING_APPROVAL: "warning",
    APPROVED: "success",
    REJECTED: "danger",
};

export const COUNSELLING_STATUS_TONE: Record<string, ChipTone> = {
    SCHEDULED: "info",
    COMPLETED: "success",
    CANCELLED: "danger",
};

// Test/exam publish-state - shared between the admin Test Series ledger and
// any other surface that renders an exam's status.
export const EXAM_STATUS_TONE: Record<string, ChipTone> = {
    PUBLISHED: "success",
    DRAFT: "warning",
    ARCHIVED: "neutral",
};

// Per-installment payment status - shared between the admin Fees & EMI page
// and the student fees page.
export const FEE_INSTALLMENT_STATUS_TONE: Record<string, ChipTone> = {
    PENDING: "neutral",
    DUE: "info",
    PAID: "success",
    OVERDUE: "warning",
    BLOCKED: "danger",
    CANCELLED: "neutral",
};

// Fee plan (not per-installment) lifecycle status.
export const FEE_PLAN_STATUS_TONE: Record<string, ChipTone> = {
    ACTIVE: "info",
    COMPLETED: "success",
    CANCELLED: "danger",
};

// Payroll run/payslip lifecycle - FINALIZED means issued but not yet paid out.
export const PAYSLIP_STATUS_TONE: Record<string, ChipTone> = {
    DRAFT: "neutral",
    FINALIZED: "warning",
    PAID: "success",
};

export function Chip({ tone = "neutral", children, dot = true }: { tone?: ChipTone; children: ReactNode; dot?: boolean }) {
    return (
        <TgBadge
            color={TONE_TO_TG_COLOR[tone]}
            size="sm"
            className="font-bold text-[10px] tracking-wide"
            prefixIcon={dot ? <span className="w-1.5 h-1.5 rounded-full bg-white" /> : undefined}
        >
            {children}
        </TgBadge>
    );
}
