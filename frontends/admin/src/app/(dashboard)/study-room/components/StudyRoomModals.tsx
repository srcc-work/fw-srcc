"use client";
import { useState, type ReactNode } from "react";
import { PAYMENT_MODE_OPTIONS, type Receipt } from "@/components/ReceiptPrint";
import { Button } from "@/components/ui/Button";
import { NumberInput, SegmentedControl, Select, Switch, Textarea, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction, useAdminData } from "@/hooks/useAdminApi";
import { dateRangeLabel, fmtDate, fmtTime, inr } from "@/lib/format";
import type { Booking, Seat, Slot } from "./types";

type Base = { onClose: () => void; onSaved: () => void };

const Shell = ({ title, children, onClose, action }: { title: string; children: ReactNode; onClose: () => void; action: ReactNode }) => (
    <Modal opened onClose={onClose} title={title} size="sm">
        <div className="flex flex-col gap-4">{children}<div className="screen-actions"><Button variant="outline" color="gray" onClick={onClose}>Close</Button>{action}</div></div>
    </Modal>
);

export function AddSeatsModal({ onClose, onSaved }: Base) {
    const { run, busy } = useAdminAction();
    const [f, setF] = useState<{ prefix: string; from: number | ""; to: number | ""; zone: string }>({ prefix: "A", from: 1, to: 20, zone: "" });
    const save = async () => {
        const res = await run("POST", "/admin/study-room/seats", f);
        if (res) { onSaved(); onClose(); }
    };
    return (
        <Shell title="Add seats" onClose={onClose} action={<Button loading={!!busy} disabled={!f.from || !f.to} onClick={save}>Add seats</Button>}>
            <div className="grid grid-cols-3 gap-3"><TextInput label="Prefix" value={f.prefix} onChange={(prefix) => setF({ ...f, prefix })} /><NumberInput label="From" min={1} value={f.from} onChange={(from) => setF({ ...f, from })} /><NumberInput label="To" min={1} value={f.to} onChange={(to) => setF({ ...f, to })} /></div>
            <TextInput label="Zone (optional)" placeholder="Quiet room, first floor..." value={f.zone} onChange={(zone) => setF({ ...f, zone })} />
            <p className="text-xs text-[var(--text-muted)]">Creates seats {f.prefix}{f.from} to {f.prefix}{f.to}. Numbers that already exist are skipped.</p>
        </Shell>
    );
}

export function EditSeatModal({ seat, booking, onClose, onSaved }: Base & { seat: Seat; booking?: Booking }) {
    const { run, busy } = useAdminAction();
    const [f, setF] = useState(seat);
    const finish = (res: unknown) => { if (res) { onSaved(); onClose(); } };
    return (
        <Shell title={`Seat ${seat.seatNumber}`} onClose={onClose} action={<><Button variant="outline" color="red" disabled={!!busy} onClick={async () => finish(await run("DELETE", `/admin/study-room/seats/${seat.id}`, undefined, "Seat deleted."))}>Delete</Button><Button loading={!!busy} onClick={async () => finish(await run("PUT", `/admin/study-room/seats/${seat.id}`, f, "Seat saved."))}>Save</Button></>}>
            {booking && <p className="text-sm">Booked by <strong>{booking.memberName}</strong> until {fmtDate(booking.endDate)}.</p>}
            <div className="grid grid-cols-2 gap-3"><TextInput label="Seat number" value={f.seatNumber} onChange={(seatNumber) => setF({ ...f, seatNumber })} /><TextInput label="Zone" value={f.zone ?? ""} onChange={(zone) => setF({ ...f, zone })} /></div>
            <Switch label="In use" description="Turn off while a seat is being repaired." checked={f.isActive} onChange={(isActive) => setF({ ...f, isActive })} />
        </Shell>
    );
}

export function SlotModal({ slot, onClose, onSaved }: Base & { slot: Slot | null }) {
    const { run, busy } = useAdminAction();
    const [f, setF] = useState<Omit<Slot, "id" | "monthlyFee"> & { monthlyFee: number | "" }>(slot ?? { name: "", startTime: "07:00", endTime: "12:00", monthlyFee: "", isActive: true });
    const finish = (res: unknown) => { if (res) { onSaved(); onClose(); } };
    return (
        <Shell title={slot ? "Edit time slot" : "Add time slot"} onClose={onClose} action={<>{slot && <Button variant="outline" color="red" disabled={!!busy} onClick={async () => finish(await run("DELETE", `/admin/study-room/slots/${slot.id}`, undefined, "Slot deleted."))}>Delete</Button>}
            <Button loading={!!busy} onClick={async () => finish(await run(slot ? "PUT" : "POST", `/admin/study-room/slots${slot ? `/${slot.id}` : ""}`, f, "Time slot saved."))}>Save</Button></>}>
            <TextInput label="Name" placeholder="Morning" value={f.name} onChange={(name) => setF({ ...f, name })} />
            <div className="grid grid-cols-2 gap-3"><TextInput label="Starts" type="time" value={f.startTime} onChange={(startTime) => setF({ ...f, startTime })} /><TextInput label="Ends" type="time" value={f.endTime} onChange={(endTime) => setF({ ...f, endTime })} /></div>
            <NumberInput label="Monthly fee (₹)" min={0} value={f.monthlyFee} onChange={(monthlyFee) => setF({ ...f, monthlyFee })} />
            <Switch label="Open for booking" checked={f.isActive} onChange={(isActive) => setF({ ...f, isActive })} />
        </Shell>
    );
}

/** Last day of an n-month booking: 5 Jan + 1 month ends 4 Feb. */
function endAfterMonths(start: string, months: number) {
    const [y, m, d] = start.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)) - 86_400_000).toISOString().slice(0, 10);
}

export function BookingModal({ seats, slots, seatId, slotId, date, onClose, onSaved }: Base & { seats: Seat[]; slots: Slot[]; seatId?: string; slotId?: string; date: string }) {
    const { data } = useAdminData("/admin/batch-form-data");
    const { run, busy } = useAdminAction();
    const [who, setWho] = useState("student");
    const [months, setMonths] = useState<number | "">(1);
    const [fee, setFee] = useState<number | "" | null>(null); // null = follow the slot's price
    const [f, setF] = useState({ seatId: seatId ?? null as string | null, slotId: slotId ?? null as string | null, studentId: null as string | null, memberName: "", memberPhone: "", startDate: date });
    const slot = slots.find((s) => s.id === f.slotId);
    const endDate = months && f.startDate ? endAfterMonths(f.startDate, months) : "";
    const amount = fee ?? (slot && months ? slot.monthlyFee * months : "");
    const save = async () => {
        const body = { ...f, ...(who === "student" ? { memberName: "" } : { studentId: null }), endDate, feeAmount: amount };
        if (await run("POST", "/admin/study-room/bookings", body, "Seat booked.")) { onSaved(); onClose(); }
    };
    return (
        <Shell title="New booking" onClose={onClose} action={<Button loading={!!busy} disabled={!f.seatId || !f.slotId || !endDate || amount === "" || (who === "student" ? !f.studentId : !f.memberName.trim())} onClick={save}>Book seat</Button>}>
            <SegmentedControl fullWidth value={who} onChange={setWho} data={[{ value: "student", label: "Our student" }, { value: "visitor", label: "Someone else" }]} />
            {who === "student" ? <Select label="Student" placeholder="Choose a student" data={(data?.students ?? []).map((s: any) => ({ value: s.id, label: `${s.fullName} (${s.email})` }))} value={f.studentId} onChange={(studentId) => setF({ ...f, studentId })} />
                : <div className="grid grid-cols-2 gap-3"><TextInput label="Name" value={f.memberName} onChange={(memberName) => setF({ ...f, memberName })} /><TextInput label="Mobile number" type="tel" value={f.memberPhone} onChange={(memberPhone) => setF({ ...f, memberPhone })} /></div>}
            <div className="grid grid-cols-2 gap-3">
                <Select label="Seat" data={seats.map((s) => ({ value: s.id, label: s.zone ? `${s.seatNumber} (${s.zone})` : s.seatNumber }))} value={f.seatId} onChange={(v) => setF({ ...f, seatId: v })} />
                <Select label="Time slot" data={slots.map((s) => ({ value: s.id, label: `${s.name} (${fmtTime(s.startTime)} to ${fmtTime(s.endTime)})` }))} value={f.slotId} onChange={(v) => setF({ ...f, slotId: v })} />
                <TextInput label="Starts" type="date" value={f.startDate} onChange={(startDate) => setF({ ...f, startDate })} />
                <NumberInput label="Months" min={1} max={24} value={months} onChange={setMonths} />
            </div>
            <NumberInput label="Fee (₹)" min={0} value={amount} onChange={setFee} description={endDate ? `Booked until ${fmtDate(endDate)}.` : undefined} />
        </Shell>
    );
}

/** Answers a student's request: book the seat they asked for, another one, or decline with a reason. */
export function RequestModal({ request, seats, bookings, onClose, onSaved }: Base & { request: Booking; seats: Seat[]; bookings: Booking[] }) {
    const { run, busy } = useAdminAction();
    const [answer, setAnswer] = useState("approve");
    const [seatId, setSeatId] = useState<string | null>(request.seatId);
    const [fee, setFee] = useState<number | "">(request.feeAmount);
    const [reason, setReason] = useState("");
    const taken = new Set(bookings.filter((b) => b.status === "ACTIVE" && b.startDate <= request.endDate && b.endDate >= request.startDate && b.startTime < request.endTime && b.endTime > request.startTime).map((b) => b.seatId));
    const free = seats.filter((s) => !taken.has(s.id));
    const approve = answer === "approve";
    const wantedGone = !free.some((s) => s.id === request.seatId);
    const save = async () => {
        const path = `/admin/study-room/bookings/${request.id}`;
        if (await (approve ? run("POST", `${path}/approve`, { seatId, feeAmount: fee }, "Seat booked. The student has been told.") : run("POST", `${path}/decline`, { reason }, "Request declined. The student has been told."))) { onSaved(); onClose(); }
    };
    return (
        <Shell title="Study seat request" onClose={onClose} action={<Button color={approve ? undefined : "red"} loading={!!busy} disabled={approve ? !free.some((s) => s.id === seatId) || fee === "" : !reason.trim()} onClick={save}>{approve ? "Book seat" : "Decline request"}</Button>}>
            <div className="text-sm"><p className="font-semibold">{request.memberName}</p><p>Seat {request.seatNumber}, {request.slotName} ({fmtTime(request.startTime)} to {fmtTime(request.endTime)})</p><p>{dateRangeLabel(request.startDate, request.endDate)}</p></div>
            <SegmentedControl fullWidth value={answer} onChange={setAnswer} data={[{ value: "approve", label: "Book it" }, { value: "decline", label: "Decline" }]} />
            {approve ? (<>
                {wantedGone && <p role="status" className="text-sm font-medium">Seat {request.seatNumber} is no longer free for these dates. {free.length ? "Choose another one." : "No other seat is free either."}</p>}
                <Select label="Seat" data={free.map((s) => ({ value: s.id, label: s.zone ? `${s.seatNumber} (${s.zone})` : s.seatNumber }))} value={free.some((s) => s.id === seatId) ? seatId : null} onChange={setSeatId} />
                <NumberInput label="Fee (₹)" min={0} value={fee} onChange={setFee} description="For the whole period. The student is asked to pay at the office." />
            </>) : <Textarea label="Reason" placeholder="The student will see this" value={reason} onChange={setReason} />}
        </Shell>
    );
}

export function PayModal({ booking, onClose, onPaid }: { booking: Booking; onClose: () => void; onPaid: (r: Receipt) => void }) {
    const { run, busy } = useAdminAction();
    const [paymentMode, setMode] = useState("CASH");
    const [reference, setReference] = useState("");
    const save = async () => { const res = await run("POST", `/admin/study-room/bookings/${booking.id}/pay`, { paymentMode, reference }, "Payment recorded."); if (res) { onClose(); onPaid(res.receipt); } };
    return (
        <Shell title="Take payment" onClose={onClose} action={<Button loading={!!busy} disabled={paymentMode !== "CASH" && !reference.trim()} onClick={save}>Record {inr(booking.feeAmount)}</Button>}>
            <p className="text-sm">{booking.memberName}, seat {booking.seatNumber}, {booking.slotName}</p>
            <Select label="Paid by" data={PAYMENT_MODE_OPTIONS} value={paymentMode} onChange={(v) => setMode(v ?? "CASH")} />
            {paymentMode !== "CASH" && <TextInput label="Reference" placeholder="UPI or cheque number" value={reference} onChange={setReference} />}
        </Shell>
    );
}
