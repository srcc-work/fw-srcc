"use client";

import { useRouter } from "next/navigation";
import { Message1, CalendarTime, UserMultiple1 } from "@tailgrids/icons";
import { resolveChartColor } from "@/lib/chartColors";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

// Deterministic (not Math.random - SSR-unsafe) subject accent color, so the
// same subject always gets the same color across renders/reloads. Mirrors
// host's BatchCard for cross-app visual consistency.
const ACCENT_COLORS = ["ocean", "cyan", "teal", "grape"] as const;
function accentForSubject(subject: string): (typeof ACCENT_COLORS)[number] {
    let hash = 0;
    for (let i = 0; i < subject.length; i++) {
        hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
    }
    return ACCENT_COLORS[hash % ACCENT_COLORS.length];
}

function scheduleSummary(availability: any): string {
    const activeDays = Object.entries(availability || {}).filter(([, v]: any) => v?.enabled);
    if (activeDays.length === 0) return "Flexible timing";
    const dayNames = activeDays.map(([day]) => day.substring(0, 3)).join(", ");
    const [, first] = activeDays[0] as [string, any];
    const slot = first.slots?.[0] || first;
    return `${dayNames} · ${slot.from}-${slot.to}`;
}

function Badge({ children, hex, variant = "light", dot }: { children: React.ReactNode; hex: string; variant?: "light" | "outline"; dot?: boolean }) {
    return (
        <span
            className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 shrink-0"
            style={
                variant === "outline"
                    ? { backgroundColor: "transparent", color: hex, border: `1px solid ${hex}66` }
                    : { backgroundColor: hex, color: "#FFFFFF" }
            }
        >
            {dot && <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-white/80" />}
            {children}
        </span>
    );
}

export function BatchCard({
    batch,
    payment,
    payingId,
    startingDm,
    onPay,
    onMessageTeacher,
    onSelectTeacher,
    feeBlockReason,
}: {
    batch: any;
    payment: any;
    payingId: string | null;
    startingDm: string | null;
    onPay: (paymentId: string) => void;
    onMessageTeacher: (teacherId: string) => void;
    onSelectTeacher: (teacher: any) => void;
    feeBlockReason?: string | null;
}) {
    const router = useRouter();
    const isPaid = payment?.status === "paid";
    const locked = (payment && !isPaid) || !!feeBlockReason;
    const accent = accentForSubject(batch.subject || "");
    const accentHex = resolveChartColor(`${accent}.6`);
    const students = batch.students || [];

    return (
        <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] hover:shadow-md transition-shadow p-5 rounded-xl shadow-sm h-full">
            <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                        <Badge hex={resolveChartColor("cyan.6")}>{batch.grade}</Badge>
                        <Badge hex={accentHex}>{batch.subject}</Badge>
                        {batch.sectionName && (
                            <Badge hex="#64748B" variant="outline">Section {batch.sectionName}</Badge>
                        )}
                        {batch.isCompleted && <Badge hex="#64748B">Completed</Badge>}
                    </div>
                    <p className="font-bold text-sm truncate text-[var(--text-primary)]">{batch.name}</p>
                    {batch.description && (
                        <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-0.5">{batch.description}</p>
                    )}
                </div>
                {payment && (
                    <Badge hex={isPaid ? "#0D9488" : "#CA8A04"} dot>
                        {isPaid ? "Paid" : "Pending"}
                    </Badge>
                )}
            </div>

            {feeBlockReason ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-2 mb-3 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/20">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{feeBlockReason}</p>
                    <Button
                        size="xs"
                        color="red"
                        onClick={() => router.push("/fees")}
                        className="w-full sm:w-auto"
                    >
                        Go to Fees
                    </Button>
                </div>
            ) : locked && payment ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-2 mb-3 px-3 py-2 rounded-lg bg-yellow-50 dark:bg-yellow-900/20">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                        ₹{payment.amount} due to join classes
                    </p>
                    <Button
                        size="xs"
                        color="teal"
                        loading={payingId === payment.id}
                        onClick={() => onPay(payment.id)}
                        className="w-full sm:w-auto"
                    >
                        Pay Now
                    </Button>
                </div>
            ) : null}

            <div
                className="flex flex-col gap-2"
                style={locked ? { opacity: 0.5, pointerEvents: "none" } : undefined}
            >
                <div
                    className="flex items-center justify-between gap-2 flex-nowrap cursor-pointer -mx-1 px-1 py-1 rounded-lg transition-colors hover:bg-[var(--surface)]"
                    onClick={() => onSelectTeacher(batch.teacher)}
                >
                    <div className="flex items-center gap-2 flex-nowrap min-w-0">
                        <div
                            className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0"
                            style={{ backgroundColor: accentHex }}
                        >
                            {(batch.teacher?.name || batch.teacher?.email || "?").charAt(0).toUpperCase()}
                        </div>
                        <p className="text-xs font-semibold truncate text-[var(--text-primary)]">{batch.teacher.name}</p>
                    </div>
                    <Tooltip label="Message teacher">
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onMessageTeacher(batch.teacher.id);
                            }}
                            className="rounded-full p-1.5 shrink-0 hover:opacity-85 disabled:opacity-50 text-white"
                            disabled={startingDm === batch.teacher.id}
                            style={{ backgroundColor: accentHex }}
                        >
                            {startingDm === batch.teacher.id ? (
                                <span className="block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" style={{ borderTopColor: "transparent" }} />
                            ) : (
                                <Message1 size={14} />
                            )}
                        </button>
                    </Tooltip>
                </div>

                <div className="flex items-center gap-1.5 flex-nowrap">
                    <CalendarTime size={13} className="text-[var(--text-muted)] shrink-0" />
                    <p className="text-xs text-[var(--text-muted)] truncate flex-1">
                        {scheduleSummary(batch.availability)}
                    </p>
                    <Button size="xs" variant="subtle" onClick={() => router.push(`/schedule?batchId=${batch.id}`)}>
                        View
                    </Button>
                </div>

                <div className="flex flex-col sm:flex-row justify-between sm:items-center mt-3 pt-3 gap-2" style={{ borderTop: "1px solid var(--border)" }}>
                    <div className="flex items-center gap-1">
                        <UserMultiple1 size={13} className="text-[var(--text-muted)]" />
                        <p className="text-xs text-[var(--text-muted)]">{batch.studentCount || 0} enrolled</p>
                        {students.length > 0 && (
                            <div className="flex items-center ml-1">
                                {students.slice(0, 3).map((s: any) => (
                                    <span key={s.id} className="relative group/hc -mr-1.5">
                                        <span
                                            className="flex items-center justify-center rounded-full font-bold text-white cursor-default border-2 border-[var(--surface-card)]"
                                            style={{ width: 20, height: 20, fontSize: 9, backgroundColor: resolveChartColor("ocean.6") }}
                                        >
                                            {(s.name || s.email || "?")[0].toUpperCase()}
                                        </span>
                                        <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-left opacity-0 transition-opacity group-hover/hc:opacity-100 z-50">
                                            <span className="block text-xs font-medium text-white">{s.name || "Unknown Student"}</span>
                                            <span className="block text-xs text-slate-400">{s.email}</span>
                                        </span>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
