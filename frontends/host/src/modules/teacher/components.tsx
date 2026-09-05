"use client";
import React, { ReactNode } from "react";
import { motion } from "motion/react";
import { ClassItem } from "./TeacherContext";

export function formatDate(value?: string) {
    if (!value) return "Flexible";
    return new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    }).format(new Date(value));
}

export function formatCurrency(amount: number) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(amount);
}

// Compact form for large aggregate figures (₹10K, ₹1.2M) — used on stat
// tiles/trend charts where precision matters less than fitting the space;
// formatCurrency above stays exact for line-item amounts (payments, etc).
// Deliberately en-US (not en-IN) for the compact notation — en-IN's compact
// units are Lakh/Crore ("₹10L", "₹1Cr"), not the K/M/B the user asked for.
export function formatCurrencyCompact(amount: number) {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "INR",
        notation: "compact",
        maximumFractionDigits: 1,
    }).format(amount);
}

export function getClassStatus(cls: ClassItem, nowTime: number) {
    const startTime = new Date(cls.scheduledFor);
    const duration = Number(cls.duration) || 60;
    const scheduledEndTime = (cls as any).scheduledEndTime
        ? new Date((cls as any).scheduledEndTime)
        : new Date(startTime.getTime() + duration * 60000);

    // If the class is more than 4 hours past its scheduled end time, consider it expired
    // even if it was never officially closed by the teacher.
    const isAbsolutelyPast =
        nowTime > scheduledEndTime.getTime() + 4 * 60 * 60 * 1000;

    if (isAbsolutelyPast && cls.status !== "COMPLETED") return "EXPIRED";

    // Checked before the recordingUrl fallback below: a class that's still
    // ONGOING/ACTIVE server-side must never read as COMPLETED just because a
    // per-track recording has already landed — LiveKit egress writes
    // recordingUrl as soon as the FIRST participant's track finishes, which
    // is well before the class itself actually ends.
    if (cls.status === "ONGOING" || cls.status === "ACTIVE") return "CURRENT";

    if (cls.status === "COMPLETED" || (cls as any).recordingUrl)
        return "COMPLETED";

    // Allow joining up to 15 minutes before the scheduled start time
    const joinWindowStart = new Date(startTime.getTime() - 15 * 60000);
    if (
        nowTime >= joinWindowStart.getTime() &&
        nowTime <= scheduledEndTime.getTime()
    )
        return "CURRENT";

    // If it's past the strict scheduledEndTime (and not active), it's expired
    if (nowTime > scheduledEndTime.getTime()) return "EXPIRED";

    return "SCHEDULED";
}

export const cardVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 },
};

// Fade-only on purpose: the old y:10 slide made the page transiently taller
// than the overflow-y-auto <main> during enter/exit, flashing a full-height
// scrollbar on every tab switch.
export const PageTransition = ({ children }: { children: ReactNode }) => (
    <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="flex-1 flex flex-col h-full z-10 w-full"
    >
        {children}
    </motion.div>
);

// Metric (the hand-rolled KPI card) retired in favor of
// components/ui/StatCard.tsx — same shape, was a duplicate implementation.
