"use client";
import { useScreen } from "@/hooks/useScreen";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus } from "@tailgrids/icons";
import { ManagementTable } from "@/components/ManagementTable";
import { ReceiptPrint, type Receipt } from "@/components/ReceiptPrint";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select, Tabs, TextInput } from "@/components/ui/FormFields";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { dateRangeLabel, fmtDate, fmtTime, inr } from "@/lib/format";
import { AddSeatsModal, BookingModal, EditSeatModal, PayModal, RequestModal, SlotModal } from "./components/StudyRoomModals";
import type { Booking, Seat, Slot } from "./components/types";

export default function StudyRoomPage() {
    const { data, isLoading, mutate } = useAdminData<{ today: string; seats: Seat[]; slots: Slot[]; bookings: Booking[] }>("/admin/study-room");
    const { run, busy } = useAdminAction();
    const seats = useMemo(() => data?.seats ?? [], [data]);
    const slots = useMemo(() => data?.slots ?? [], [data]);
    const bookings = useMemo(() => data?.bookings ?? [], [data]);
    const asked = useSearchParams().get("tab"); // a notification links straight to the requests
    const [tab, setTab] = useState(asked === "requests" ? asked : "seats");
    const requests = bookings.filter((b) => b.status === "REQUESTED").reverse(); // oldest first
    const [dateChoice, setDate] = useState("");
    const [slotChoice, setSlot] = useState<string | null>(null);
    type Open = { kind: "seats" } | { kind: "seat"; seat: Seat } | { kind: "slot"; slot: Slot | null } | { kind: "book"; seatId?: string } | { kind: "pay"; booking: Booking } | { kind: "answer"; booking: Booking };
    const [modal, setScreen] = useScreen<(Open & { id: string }) | null>("room", null, (id) => {
        const [kind, of] = id.split(":");
        const seat = seats.find((s) => s.id === of), slotOf = slots.find((s) => s.id === of), booking = bookings.find((b) => b.id === of);
        const found: Open | null = kind === "seats" && data ? { kind } : kind === "seat" && seat ? { kind, seat } : kind === "slot" && data && (!of || slotOf) ? { kind, slot: slotOf ?? null } : kind === "book" && data ? { kind, seatId: of } : (kind === "pay" || kind === "answer") && booking ? { kind, booking } : null;
        return found && { ...found, id };
    });
    const setModal = (m: Open) => { const of = m.kind === "seat" ? m.seat.id : m.kind === "slot" ? m.slot?.id : m.kind === "book" ? m.seatId : m.kind === "pay" || m.kind === "answer" ? m.booking.id : undefined; setScreen({ ...m, id: of ? `${m.kind}:${of}` : m.kind }); };
    const [cancelling, setCancelling] = useState<Booking | null>(null);
    const [printing, setPrinting] = useState<Receipt | null>(null);
    const today = data?.today ?? "";
    const date = dateChoice || today;
    const slot = slots.find((s) => s.id === slotChoice) ?? slots.find((s) => s.isActive);

    // A seat is taken if any active booking covers this date at an overlapping time.
    const takenBy = useMemo(() => {
        const map = new Map<string, Booking>();
        if (slot) for (const b of bookings) if (b.status === "ACTIVE" && b.startDate <= date && b.endDate >= date && b.startTime < slot.endTime && b.endTime > slot.startTime) map.set(b.seatId, b);
        return map;
    }, [bookings, date, slot]);
    const usable = seats.filter((s) => s.isActive);
    const unpaid = bookings.filter((b) => b.status === "ACTIVE" && !b.paidAt);
    const zones = [...new Set(seats.map((s) => s.zone ?? ""))];
    const close = () => setScreen(null);

    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={tab} onChange={setTab} items={[{ value: "seats", label: "Seats" }, { value: "requests", label: requests.length ? `Requests (${requests.length})` : "Requests" }, { value: "bookings", label: "Bookings" }, { value: "slots", label: "Time slots and fees" }]} />
                <div className="flex gap-2">
                    {tab === "seats" && <Button variant="outline" leftSection={<Plus size={16} />} onClick={() => setModal({ kind: "seats" })}>Add seats</Button>}
                    {tab === "slots" ? <Button leftSection={<Plus size={16} />} onClick={() => setModal({ kind: "slot", slot: null })}>Add time slot</Button> : <Button disabled={!usable.length || !slot} onClick={() => setModal({ kind: "book" })}>New booking</Button>}
                </div>
            </div>
            {tab === "seats" && (<>
                <StatStrip>
                    <StatCard label="Seats" value={usable.length} /><StatCard label="Free in this slot" value={slot ? usable.filter((s) => !takenBy.has(s.id)).length : "-"} />
                    <StatCard label="Payments due" value={inr(unpaid.reduce((s, b) => s + b.feeAmount, 0))} hint={unpaid.length ? `${unpaid.length} bookings` : undefined} />
                </StatStrip>
                {!isLoading && (seats.length === 0 || !slot) ? (
                    <EmptyState icon={<Plus size={26} />} title="Set up the study room" description="Add your seats and at least one time slot with its monthly fee, then start booking."
                        action={<div className="flex gap-2">{seats.length === 0 && <Button onClick={() => setModal({ kind: "seats" })}>Add seats</Button>}{!slot && <Button variant="outline" onClick={() => setModal({ kind: "slot", slot: null })}>Add time slot</Button>}</div>} />
                ) : (
                    <section className="space-y-5 rounded-xl border border-[var(--border)] bg-[var(--surface-card)] p-5">
                        <div className="flex flex-wrap items-end gap-3">
                            <TextInput label="Date" type="date" value={date} onChange={setDate} className="w-[180px]" />
                            <Select label="Time slot" className="w-[260px]" value={slot?.id ?? null} onChange={setSlot} data={slots.filter((s) => s.isActive).map((s) => ({ value: s.id, label: `${s.name} (${fmtTime(s.startTime)} to ${fmtTime(s.endTime)})` }))} />
                            <div className="flex gap-4 pb-2 text-xs text-[var(--text-muted)]">
                                {[["Free", "border border-[#11224E] dark:border-slate-300"], ["Booked", "bg-[#11224E] dark:bg-slate-500"], ["Not in use", "bg-slate-300 dark:bg-slate-700"]].map(([l, cls]) => <span key={l} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${cls}`} />{l}</span>)}
                            </div>
                        </div>
                        {zones.map((z) => (
                            <div key={z}>
                                {zones.length > 1 && <h3 className="mb-2 text-sm font-semibold">{z || "Other seats"}</h3>}
                                <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2">
                                    {seats.filter((s) => (s.zone ?? "") === z).map((s) => {
                                        const b = takenBy.get(s.id);
                                        const cls = !s.isActive ? "bg-slate-300 text-slate-700 dark:bg-slate-700 dark:text-slate-300" : b ? "bg-[#11224E] text-white dark:bg-slate-500" : "border border-[#11224E] hover:bg-[var(--surface)] dark:border-slate-300";
                                        return (
                                            <button key={s.id} type="button" className={`min-h-[60px] rounded-lg px-2 py-2 text-left ${cls}`} aria-label={`Seat ${s.seatNumber}, ${!s.isActive ? "not in use" : b ? `booked by ${b.memberName} until ${fmtDate(b.endDate)}` : "free"}`}
                                                onClick={() => (s.isActive && !b ? setModal({ kind: "book", seatId: s.id }) : setModal({ kind: "seat", seat: s }))}>
                                                <span className="block text-sm font-bold">{s.seatNumber}</span><span className="block truncate text-xs">{b ? b.memberName : s.isActive ? "Free" : "Not in use"}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </section>
                )}
            </>)}
            {tab === "requests" && (
                <ManagementTable rows={requests} isLoading={isLoading} getId={(b) => b.id} getSearchText={(b) => `${b.memberName} ${b.memberPhone ?? ""} ${b.seatNumber}`} searchPlaceholder="Search by name, phone or seat..." emptyMessage="No requests waiting. Students ask for a seat from their Library page."
                    columns={[
                        { key: "m", label: "Student", render: (b) => <div><p className="font-semibold">{b.memberName}</p>{b.memberPhone && <p className="text-xs text-[var(--text-muted)]">{b.memberPhone}</p>}</div> },
                        { key: "s", label: "Seat", render: (b) => <div><p>{b.seatNumber}</p><p className="text-xs text-[var(--text-muted)]">{b.slotName}</p></div> },
                        { key: "d", label: "Dates", render: (b) => dateRangeLabel(b.startDate, b.endDate) },
                        { key: "f", label: "Fee", render: (b) => inr(b.feeAmount) },
                        { key: "a", label: "", render: (b) => <div className="flex justify-end"><Button size="sm" onClick={() => setModal({ kind: "answer", booking: b })}>Answer</Button></div> },
                    ]} />
            )}
            {tab === "bookings" && (
                <ManagementTable rows={bookings.filter((b) => b.status !== "REQUESTED")} isLoading={isLoading} getId={(b) => b.id} getSearchText={(b) => `${b.memberName} ${b.memberPhone ?? ""} ${b.seatNumber}`} searchPlaceholder="Search by name, phone or seat..." emptyMessage="No bookings yet."
                    columns={[
                        { key: "m", label: "Name", render: (b) => <div><p className="font-semibold">{b.memberName}</p><p className="text-xs text-[var(--text-muted)]">{b.memberPhone ?? (b.studentId ? "Student" : "Visitor")}</p></div> },
                        { key: "s", label: "Seat", render: (b) => <div><p>{b.seatNumber}</p><p className="text-xs text-[var(--text-muted)]">{b.slotName}</p></div> },
                        { key: "d", label: "Dates", render: (b) => dateRangeLabel(b.startDate, b.endDate) },
                        { key: "f", label: "Fee", render: (b) => inr(b.feeAmount) },
                        { key: "t", label: "Status", render: (b) => b.status === "CANCELLED" ? <Chip tone="neutral">Cancelled</Chip> : b.status === "DECLINED" ? <Chip tone="neutral">Declined</Chip> : !b.paidAt ? <Chip tone="warning">Payment due</Chip> : b.endDate < today ? <Chip tone="neutral">Ended</Chip> : <Chip tone="success">Paid</Chip> },
                        { key: "a", label: "", render: (b) => (
                            <div className="flex justify-end gap-2">
                                {b.status === "ACTIVE" && !b.paidAt && <Button size="sm" onClick={() => setModal({ kind: "pay", booking: b })}>Take payment</Button>}
                                {b.receipt && <Button size="sm" variant="outline" color="gray" onClick={() => setPrinting(b.receipt)}>Receipt</Button>}
                                {b.status === "ACTIVE" && b.endDate >= today && <Button size="sm" variant="outline" color="red" onClick={() => setCancelling(b)}>Cancel</Button>}
                            </div>) },
                    ]} />
            )}
            {tab === "slots" && (
                <ManagementTable rows={slots} isLoading={isLoading} getId={(s) => s.id} getSearchText={(s) => s.name} emptyMessage="No time slots yet."
                    columns={[
                        { key: "n", label: "Slot", render: (s) => <span className="font-semibold">{s.name}</span> },
                        { key: "t", label: "Time", render: (s) => `${fmtTime(s.startTime)} to ${fmtTime(s.endTime)}` },
                        { key: "f", label: "Monthly fee", render: (s) => inr(s.monthlyFee) },
                        { key: "s", label: "Status", render: (s) => <Chip tone={s.isActive ? "success" : "neutral"}>{s.isActive ? "Open" : "Closed"}</Chip> },
                        { key: "a", label: "", render: (s) => <div className="flex justify-end"><Button size="sm" variant="outline" color="gray" onClick={() => setModal({ kind: "slot", slot: s })}>Edit</Button></div> },
                    ]} />
            )}
            {modal?.kind === "seats" && <AddSeatsModal onClose={close} onSaved={mutate} />}
            {modal?.kind === "seat" && <EditSeatModal seat={modal.seat} booking={takenBy.get(modal.seat.id)} onClose={close} onSaved={mutate} />}
            {modal?.kind === "slot" && <SlotModal slot={modal.slot} onClose={close} onSaved={mutate} />}
            {modal?.kind === "book" && <BookingModal seats={usable} slots={slots.filter((s) => s.isActive)} seatId={modal.seatId} slotId={slot?.id} date={date} onClose={close} onSaved={mutate} />}
            {modal?.kind === "answer" && <RequestModal request={modal.booking} seats={usable} bookings={bookings} onClose={close} onSaved={mutate} />}
            {modal?.kind === "pay" && <PayModal booking={modal.booking} onClose={close} onPaid={(r) => { mutate(); setPrinting(r); }} />}
            <ConfirmModal opened={!!cancelling} danger title="Cancel booking" message={cancelling ? `Cancel ${cancelling.memberName}'s booking for seat ${cancelling.seatNumber}? The seat becomes free. Any refund is handled by you.` : ""} confirmLabel="Cancel booking" cancelLabel="Keep it" loading={!!busy} onClose={() => setCancelling(null)}
                onConfirm={async () => { if (cancelling && await run("POST", `/admin/study-room/bookings/${cancelling.id}/cancel`, {}, "Booking cancelled.")) { setCancelling(null); mutate(); } }} />
            {printing && <ReceiptPrint receipt={printing} onDone={() => setPrinting(null)} />}
        </div>
    );
}
