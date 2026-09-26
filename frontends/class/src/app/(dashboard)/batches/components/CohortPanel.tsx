"use client";

import { useRouter } from "next/navigation";
import { Message1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";

function scheduleSummary(availability: any): string {
    const activeDays = Object.entries(availability || {}).filter(([, v]: any) => v?.enabled);
    if (activeDays.length === 0) return "Flexible timing";
    const dayNames = activeDays.map(([day]) => day.charAt(0).toUpperCase() + day.substring(1, 3)).join(", ");
    const [, first] = activeDays[0] as [string, any];
    const slot = first.slots?.[0] || first;
    return `${dayNames} · ${slot.from}-${slot.to}`;
}

interface CohortPanelProps {
    name: string;
    batches: any[];
    paymentsByBatch: Map<string, any>;
    feeBlockByBatch: Map<string, string>;
    payingId: string | null;
    startingDm: string | null;
    onPay: (paymentId: string) => void;
    onMessageTeacher: (teacherId: string) => void;
    onSelectTeacher: (teacher: any) => void;
}

/** One cohort (e.g. "Achiever XII") as a single ruled sheet: header with the
 * roster facts, then one row per subject slot with faculty, timing and the
 * row's own access/fee action. Replaces one-card-per-subject. */
export function CohortPanel({
    name,
    batches,
    paymentsByBatch,
    feeBlockByBatch,
    payingId,
    startingDm,
    onPay,
    onMessageTeacher,
    onSelectTeacher,
}: CohortPanelProps) {
    const router = useRouter();
    const first = batches[0];
    const enrolled = Math.max(...batches.map((b) => b.studentCount || 0));

    return (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
                <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[#11224E] dark:text-white">{name}</h2>
                    {first?.description && (
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">{first.description}</p>
                    )}
                </div>
                <p className="text-xs text-slate-500">
                    {[
                        first?.grade,
                        first?.sectionName ? `Section ${first.sectionName}` : null,
                        `${batches.length} subject${batches.length === 1 ? "" : "s"}`,
                        `${enrolled} enrolled`,
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
            </header>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {batches.map((batch) => {
                    const payment = paymentsByBatch.get(batch.id);
                    const isPaid = payment?.status === "paid";
                    const feeBlockReason = feeBlockByBatch.get(batch.id);
                    const locked = (payment && !isPaid) || !!feeBlockReason;
                    const teacher = batch.teacher;
                    return (
                        <li
                            key={batch.id}
                            id={`batch-${batch.id}`}
                            className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center"
                        >
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{batch.subject}</p>
                                {batch.isCompleted && <p className="text-xs text-slate-500">Completed</p>}
                            </div>

                            <div className={`flex min-w-0 items-center gap-2 ${locked ? "opacity-50" : ""}`}>
                                {teacher && (
                                    <>
                                        <button
                                            type="button"
                                            disabled={locked}
                                            onClick={() => onSelectTeacher(teacher)}
                                            className="flex min-w-0 items-center gap-2 text-left hover:text-[#F87B1B] transition-colors"
                                        >
                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#11224E] text-xs font-bold text-white">
                                                {(teacher.name || teacher.email || "?").charAt(0).toUpperCase()}
                                            </span>
                                            <span className="truncate text-sm text-slate-700 dark:text-slate-200">{teacher.name}</span>
                                        </button>
                                        <Tooltip label="Message teacher">
                                            <button
                                                type="button"
                                                onClick={() => onMessageTeacher(teacher.id)}
                                                disabled={locked || startingDm === teacher.id}
                                                className="shrink-0 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#11224E] disabled:opacity-50 dark:hover:bg-slate-800"
                                                aria-label="Message teacher"
                                            >
                                                {startingDm === teacher.id ? (
                                                    <span className="block h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-[#11224E]" />
                                                ) : (
                                                    <Message1 size={14} />
                                                )}
                                            </button>
                                        </Tooltip>
                                    </>
                                )}
                            </div>

                            <p className={`truncate text-sm text-slate-500 ${locked ? "opacity-50" : ""}`}>
                                {scheduleSummary(batch.availability)}
                            </p>

                            <div className="flex items-center gap-2 md:justify-end">
                                {feeBlockReason ? (
                                    <>
                                        <span className="text-xs font-semibold text-red-600">{feeBlockReason}</span>
                                        <Button size="xs" color="red" onClick={() => router.push("/fees")}>
                                            Go to Fees
                                        </Button>
                                    </>
                                ) : locked && payment ? (
                                    <>
                                        <span className="text-xs font-semibold text-amber-600">₹{payment.amount} due</span>
                                        <Button size="xs" loading={payingId === payment.id} onClick={() => onPay(payment.id)}>
                                            Pay now
                                        </Button>
                                    </>
                                ) : (
                                    <Button size="xs" variant="outline" onClick={() => router.push(`/schedule?batchId=${batch.id}`)}>
                                        View schedule
                                    </Button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
