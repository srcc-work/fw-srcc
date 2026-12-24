"use client";
import { useState } from "react";
import { Plus } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { NumberInput, Select, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { useScreen } from "@/hooks/useScreen";
import { dateRangeLabel, fmtDate, fmtTime, inr, isoToday } from "@/lib/format";

interface Slot { id: string; name: string; startTime: string; endTime: string; monthlyFee: number }
interface Booking { id: string; seatNumber: string; zone: string | null; slotName: string; startTime: string; endTime: string; startDate: string; endDate: string; feeAmount: number; paidAt: string | null; status: "ACTIVE" | "REQUESTED" | "DECLINED" | "CANCELLED" }
interface Options { slots: Slot[]; seats: { id: string; seatNumber: string; zone: string | null }[]; endDate?: string; feeAmount?: number }

const stateOf = (b: Booking): [string, ChipTone] => b.status === "REQUESTED" ? ["Waiting for the office", "info"] : b.status === "DECLINED" ? ["Not booked", "neutral"] : b.paidAt ? ["Paid", "success"] : [`${inr(b.feeAmount)} due`, "warning"];

function AskForSeat({ slots, onClose, onSent }: { slots: Slot[]; onClose: () => void; onSent: () => void }) {
    const { run, busy } = usePortalAction();
    const [slotId, setSlotId] = useState<string | null>(slots.length === 1 ? slots[0].id : null);
    const [startDate, setStartDate] = useState(isoToday);
    const [months, setMonths] = useState<number | "">(1);
    const [seatId, setSeatId] = useState<string | null>(null);
    const ready = !!slotId && !!startDate && startDate >= isoToday() && !!months && months >= 1 && months <= 12;
    const { data, error, isLoading, mutate } = usePortalData<Options>(ready ? `/student/study-room/options?${new URLSearchParams({ slotId: slotId!, startDate, months: String(months) })}` : null);
    const seats = ready && !error ? data?.seats ?? [] : [];
    const seat = seats.find((s) => s.id === seatId);
    const send = async () => {
        if (await run("POST", "/student/study-bookings", { slotId, startDate, months, seatId }, "Request sent. The office will answer soon.")) { onSent(); onClose(); }
        else mutate(); // the seat may have just been taken
    };
    return (
        <Modal opened onClose={onClose} title="Ask for a study seat" size="sm">
            <div className="flex flex-col gap-4">
                <Select label="Time slot" required placeholder="Choose a time" data={slots.map((s) => ({ value: s.id, label: `${s.name}, ${fmtTime(s.startTime)} to ${fmtTime(s.endTime)} (${inr(s.monthlyFee)} a month)` }))} value={slotId} onChange={setSlotId} />
                <div className="grid grid-cols-2 gap-3">
                    <TextInput label="Starts" type="date" required value={startDate} onChange={setStartDate} error={startDate && startDate < isoToday() ? "This date has passed." : undefined} />
                    <NumberInput label="Months" required min={1} max={12} value={months} onChange={setMonths} />
                </div>
                {ready && (
                    <fieldset>
                        <legend className="mb-2 text-sm font-medium">Choose a free seat</legend>
                        {error ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error.message}</p>
                            : isLoading && !data ? <p className="text-sm text-slate-600 dark:text-slate-300">Looking for free seats...</p>
                                : seats.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-300">No seats are free for these dates. Try another time slot or start date.</p> : (
                                    <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
                                        {seats.map((s) => (
                                            <button key={s.id} type="button" aria-pressed={s.id === seatId} onClick={() => setSeatId(s.id)}
                                                className={`min-h-[52px] rounded-lg border px-2 py-1.5 text-left ${s.id === seatId ? "border-[#F87B1B] bg-[#11224E] text-white" : "border-slate-400 hover:bg-slate-100 dark:border-slate-500 dark:hover:bg-slate-800"}`}>
                                                <span className="block text-sm font-bold">{s.seatNumber}</span>
                                                {s.zone && <span className="block truncate text-xs">{s.zone}</span>}
                                            </button>
                                        ))}
                                    </div>
                                )}
                    </fieldset>
                )}
                {seat && data?.endDate && <p className="text-sm">Seat <strong>{seat.seatNumber}</strong> until {fmtDate(data.endDate)}. Fee <strong>{inr(data.feeAmount ?? 0)}</strong>, paid at the office once it is approved.</p>}
                <div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Close</Button><Button loading={busy} disabled={!seat} onClick={send}>Send request</Button></div>
            </div>
        </Modal>
    );
}

/** The student's study-room seats, and asking for one. Hidden where the institute has no study room. */
export function StudySeat() {
    const { data, mutate } = usePortalData<{ bookings: Booking[] }>("/student/study-bookings");
    const { data: options } = usePortalData<Options>("/student/study-room/options");
    const { run, busy } = usePortalAction();
    const confirm = useConfirm();
    const slots = options?.slots ?? [];
    const [asking, setAsking] = useScreen<boolean>("study-seat", false);
    const rows = (data?.bookings ?? []).filter((b) => b.status !== "CANCELLED" && b.endDate >= isoToday());
    if (!data || (rows.length === 0 && slots.length === 0)) return null;
    const waiting = rows.some((b) => b.status === "REQUESTED");
    const withdraw = async (b: Booking) => {
        if (await confirm({ title: "Withdraw request", message: `Withdraw your request for seat ${b.seatNumber}?`, confirmLabel: "Withdraw" }) && await run("DELETE", `/student/study-bookings/${b.id}`, undefined, "Request withdrawn.")) mutate();
    };
    return (
        <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">Your study room seat</h2>
                {slots.length > 0 && !waiting && <Button size="sm" leftSection={<Plus size={16} />} onClick={() => setAsking(true)}>Ask for a seat</Button>}
            </div>
            {rows.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">You have no seat yet. Choose a time and a free seat, and the office will confirm it.</p> : (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                    {rows.map((b) => { const [label, tone] = stateOf(b); return (
                        <li key={b.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                            <p className="text-2xl font-bold">{b.seatNumber}</p>
                            <div className="min-w-[180px] flex-1 text-sm">
                                <p className="font-medium">{b.slotName}, {fmtTime(b.startTime)} to {fmtTime(b.endTime)}{b.zone ? `, ${b.zone}` : ""}</p>
                                <p className="text-slate-600 dark:text-slate-300">{dateRangeLabel(b.startDate, b.endDate)}</p>
                            </div>
                            <Chip tone={tone}>{label}</Chip>
                            {b.status === "REQUESTED" && <Button size="sm" variant="outline" color="gray" disabled={busy} onClick={() => withdraw(b)}>Withdraw</Button>}
                        </li>); })}
                </ul>
            )}
            {asking && options && !waiting && <AskForSeat slots={slots} onClose={() => setAsking(false)} onSent={mutate} />}
        </section>
    );
}
